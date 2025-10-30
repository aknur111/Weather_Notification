package com.example.weather.web.strategy;

import com.example.weather.core.model.DailyPoint;
import com.example.weather.core.model.HourlyPoint;
import com.example.weather.core.model.WeatherData;
import com.example.weather.core.model.WeatherDataBuilder;
import com.example.weather.core.model.WeatherSnapshot;
import com.example.weather.core.strategy.UpdateStrategy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.netty.http.client.PrematureCloseException;
import reactor.util.retry.Retry;

import java.net.ConnectException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeoutException;

@Component
public class OpenMeteoStrategy implements UpdateStrategy {

    private static final Logger log = LoggerFactory.getLogger(OpenMeteoStrategy.class);

    private final WebClient http = WebClient.create();

    @Value("${weather.default.lat:43.2567}")
    private double defaultLat;

    @Value("${weather.default.lon:76.9286}")
    private double defaultLon;


    @Override
    public WeatherSnapshot fetch() {
        return fetchFor(defaultLat, defaultLon);
    }

    public WeatherSnapshot fetchFor(double lat, double lon) {
        try {
            return fetchAt(lat, lon);
        } catch (RuntimeException e) {
            throw e;
        } catch (Exception e) {
            throw new RuntimeException("OpenMeteoStrategy.fetchFor failed", e);
        }
    }


    @SuppressWarnings("unchecked")
    private WeatherSnapshot fetchAt(double lat, double lon) {

        String hourlyParams = "temperature_2m,apparent_temperature,precipitation,visibility,uv_index,pressure_msl,wind_speed_10m";
        String dailyParams  = "temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset";

        String forecastUrl = "https://api.open-meteo.com/v1/forecast"
                + "?latitude=" + lat
                + "&longitude=" + lon
                + "&current=temperature_2m,apparent_temperature,precipitation,weather_code,relative_humidity_2m,pressure_msl,wind_speed_10m,wind_gusts_10m,visibility,uv_index"
                + "&hourly=" + hourlyParams
                + "&daily=" + dailyParams
                + "&timezone=auto&past_days=5&forecast_days=10";

        Map<String, Object> root = callJson(forecastUrl, "forecast");

        if (root == null) throw new RuntimeException("forecast_io_null");

        Map<String, Object> current   = (Map<String, Object>) root.get("current");
        Map<String, Object> hourlyObj = (Map<String, Object>) root.get("hourly");
        Map<String, Object> dailyObj  = (Map<String, Object>) root.get("daily");

        if (current == null || hourlyObj == null || dailyObj == null) {
            throw new RuntimeException("forecast_parse_missing");
        }

        List<String> hourlyTimes = (List<String>) hourlyObj.get("time");
        List<Double> hTemp  = (List<Double>) hourlyObj.get("temperature_2m");
        List<Double> hFeels = (List<Double>) hourlyObj.get("apparent_temperature");
        List<Double> hPrec  = (List<Double>) hourlyObj.get("precipitation");
        List<Double> hVis   = (List<Double>) hourlyObj.get("visibility");       // метры
        List<Double> hUv    = (List<Double>) hourlyObj.get("uv_index");
        List<Double> hPress = (List<Double>) hourlyObj.get("pressure_msl");
        List<Double> hWind  = (List<Double>) hourlyObj.get("wind_speed_10m");

        int wcode = ((Number) current.getOrDefault("weather_code", 0)).intValue();
        String cond = codeToCondition(wcode);

        List<HourlyPoint> hourlyOut = new ArrayList<>();
        if (hourlyTimes != null) {
            for (int i = 0; i < hourlyTimes.size(); i++) {
                Instant t = parseLocal(hourlyTimes.get(i));
                hourlyOut.add(new HourlyPoint(
                        t,
                        safeGet(hTemp, i),
                        safeGet(hFeels, i),
                        safeGet(hWind, i),
                        metersToKm(safeGet(hVis, i)),
                        safeGet(hPrec, i),
                        safeGet(hPress, i),
                        safeGet(hUv, i),
                        cond
                ));
            }
        }

        List<String> dailyDates = (List<String>) dailyObj.get("time");
        List<Double> dMax   = (List<Double>) dailyObj.get("temperature_2m_max");
        List<Double> dMin   = (List<Double>) dailyObj.get("temperature_2m_min");
        List<Double> dPrec  = (List<Double>) dailyObj.get("precipitation_sum");
        List<Double> dWind  = (List<Double>) dailyObj.get("wind_speed_10m_max");
        List<String> dSunrise = (List<String>) dailyObj.get("sunrise");
        List<String> dSunset  = (List<String>) dailyObj.get("sunset");

        List<DailyPoint> dailyOut = new ArrayList<>();
        if (dailyDates != null) {
            for (int i = 0; i < dailyDates.size(); i++) {
                dailyOut.add(new DailyPoint(
                        LocalDate.parse(dailyDates.get(i)),
                        safeGet(dMin, i),
                        safeGet(dMax, i),
                        safeGet(dPrec, i),
                        safeGet(dWind, i),
                        cond
                ));
            }
        }

        double temp     = num(current, "temperature_2m");
        double feels    = num(current, "apparent_temperature");
        double humidity = num(current, "relative_humidity_2m");
        double pressure = num(current, "pressure_msl");
        double wind     = num(current, "wind_speed_10m");
        double gust     = num(current, "wind_gusts_10m");
        double visKm    = num(current, "visibility") / 1000.0;
        double uv       = num(current, "uv_index");
        double prec     = num(current, "precipitation");

        Instant sunrise0 = (dSunrise != null && !dSunrise.isEmpty() && dSunrise.get(0) != null)
                ? parseLocal(dSunrise.get(0)) : null;
        Instant sunset0  = (dSunset  != null && !dSunset.isEmpty()  && dSunset.get(0)  != null)
                ? parseLocal(dSunset.get(0))  : null;

        Instant moonrise0 = null, moonset0 = null;
        String  moonPhase0 = "Unknown";
        double  moonIllum0 = 0.0;
        try {
            LocalDate start = LocalDate.now();
            LocalDate end   = start.plusDays(9);
            String astroUrl = "https://api.open-meteo.com/v1/astronomy"
                    + "?latitude=" + lat
                    + "&longitude=" + lon
                    + "&daily=moonrise,moonset,moon_phase,moon_illumination"
                    + "&timezone=auto&start_date=" + start + "&end_date=" + end;

            Map<String, Object> astro = callJson(astroUrl, "astronomy");
            if (astro != null) {
                Map<String, Object> ad = (Map<String, Object>) astro.get("daily");
                if (ad != null) {
                    List<String> mr = (List<String>) ad.get("moonrise");
                    List<String> ms = (List<String>) ad.get("moonset");
                    List<Double> mp = (List<Double>) ad.get("moon_phase");
                    List<Double> mi = (List<Double>) ad.get("moon_illumination");
                    if (mr != null && !mr.isEmpty() && mr.get(0) != null) moonrise0 = parseLocal(mr.get(0));
                    if (ms != null && !ms.isEmpty() && ms.get(0) != null) moonset0  = parseLocal(ms.get(0));
                    if (mp != null && !mp.isEmpty()) moonPhase0 = moonPhaseName(mp.get(0));
                    if (mi != null && !mi.isEmpty()) moonIllum0  = mi.get(0);
                }
            }
        } catch (RuntimeException e) {
            log.warn("Astronomy call failed: {}", e.getMessage());
        }

        WeatherData data = new WeatherDataBuilder()
                .locationName("Selected Location")
                .latitude(lat)
                .longitude(lon)
                .tempC(temp)
                .feelsLikeC(feels)
                .condition(cond)
                .humidity(humidity)
                .pressureHpa(pressure)
                .windKph(wind)
                .windGustKph(gust)
                .visibilityKm(visKm)
                .uvIndex(uv)
                .precipitationMm(prec)
                .sunrise(sunrise0)
                .sunset(sunset0)
                .moonrise(moonrise0)
                .moonset(moonset0)
                .moonPhase(moonPhase0)
                .moonIllumination(moonIllum0)
                .build();

        return new WeatherSnapshot(data, hourlyOut, dailyOut);
    }


    private Map<String, Object> callJson(String url, String tag) {
        return http.get()
                .uri(url)
                .accept(MediaType.APPLICATION_JSON)
                .retrieve()
                .bodyToMono(Map.class)
                .timeout(Duration.ofSeconds(15))
                .retryWhen(
                        Retry.backoff(3, Duration.ofMillis(300))
                                .maxBackoff(Duration.ofSeconds(2))
                                // Ретраим только сетевые сбои/таймауты. НИКОГДА не ретраим InterruptedException.
                                .filter(ex ->
                                        (ex instanceof ConnectException) ||
                                                (ex instanceof PrematureCloseException) ||
                                                (ex instanceof TimeoutException))
                )
                .doOnCancel(() -> log.debug("Open-Meteo {} request cancelled by client", tag))
                .onErrorMap(InterruptedException.class, ex -> {
                    Thread.currentThread().interrupt();
                    return new RuntimeException(tag + "_interrupted", ex);
                })
                .onErrorMap(WebClientResponseException.class,
                        ex -> new RuntimeException(tag + "_http_" + ex.getStatusCode().value(), ex))
                .onErrorMap(ex -> new RuntimeException(tag + "_io", ex))
                .block();
    }


    private static double num(Map<String, Object> m, String key) {
        Object v = (m == null) ? null : m.get(key);
        return (v instanceof Number) ? ((Number) v).doubleValue() : 0.0;
    }

    private static double safeGet(List<Double> list, int i) {
        if (list == null || i < 0 || i >= list.size()) return 0.0;
        Double v = list.get(i);
        return v == null ? 0.0 : v;
    }

    private static double metersToKm(double m) { return m / 1000.0; }

    private static Instant parseLocal(String iso) {
        return LocalDateTime.parse(iso).atZone(ZoneId.systemDefault()).toInstant();
    }

    private String codeToCondition(int code) {
        return switch (code) {
            case 0 -> "Clear";
            case 1, 2 -> "Partly Cloudy";
            case 3 -> "Overcast";
            case 45, 48 -> "Fog";
            case 51, 53, 55, 61, 63, 65 -> "Rain";
            case 71, 73, 75 -> "Snow";
            case 95, 96, 99 -> "Thunderstorm";
            default -> "Unknown";
        };
    }

    private String moonPhaseName(double v) {
        if (v < 0.125) return "New Moon";
        if (v < 0.25)  return "Waxing Crescent";
        if (v < 0.375) return "First Quarter";
        if (v < 0.5)   return "Waxing Gibbous";
        if (v < 0.625) return "Full Moon";
        if (v < 0.75)  return "Waning Gibbous";
        if (v < 0.875) return "Last Quarter";
        return "Waning Crescent";
    }
}
