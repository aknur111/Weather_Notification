package com.example.weather.core.strategy;

import com.example.weather.core.model.DailyPoint;
import com.example.weather.core.model.HourlyPoint;
import com.example.weather.core.model.WeatherData;
import com.example.weather.core.model.WeatherDataBuilder;
import com.example.weather.core.model.WeatherSnapshot;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;

public class RealTimeSensorPollingStrategy implements UpdateStrategy {
    @Override
    public WeatherSnapshot fetch() {
        ThreadLocalRandom r = ThreadLocalRandom.current();

        double temp = round1(r.nextDouble(-10.0, 35.0));
        double feels = round1(temp + r.nextDouble(-2.0, 2.0));
        double humidity = round1(r.nextDouble(20.0, 90.0));
        double pressure = round1(r.nextDouble(980.0, 1030.0));
        double wind = round1(r.nextDouble(0.0, 30.0));
        double gust = round1(wind + r.nextDouble(0.0, 10.0));
        double vis = round1(r.nextDouble(5.0, 50.0));
        double uv = round1(r.nextDouble(0.0, 10.0));
        double precip = round1(r.nextDouble(0.0, 2.0));
        String cond = precip > 0.2 ? "Rain" : (uv > 6.0 ? "Clear" : "Partly Cloudy");

        Instant now = Instant.now();
        WeatherData current = new WeatherDataBuilder()
                .locationName("Simulated")
                .latitude(43.2567)
                .longitude(76.9286)
                .tempC(temp)
                .feelsLikeC(feels)
                .condition(cond)
                .humidity(humidity)
                .pressureHpa(pressure)
                .windKph(wind)
                .windGustKph(gust)
                .visibilityKm(vis)
                .uvIndex(uv)
                .precipitationMm(precip)
                .sunrise(now.atZone(ZoneOffset.UTC).withHour(3).withMinute(30).withSecond(0).toInstant())
                .sunset(now.atZone(ZoneOffset.UTC).withHour(14).withMinute(30).withSecond(0).toInstant())
                .moonrise(now.atZone(ZoneOffset.UTC).withHour(0).withMinute(30).withSecond(0).toInstant())
                .moonset(now.atZone(ZoneOffset.UTC).withHour(9).withMinute(30).withSecond(0).toInstant())
                .moonPhase("Waxing Gibbous")
                .moonIllumination(72)
                .ts(now)
                .build();

        List<HourlyPoint> hourly = new ArrayList<>();
        for (int i = 0; i < 24; i++) {
            Instant t = now.plusSeconds(i * 3600L);
            double ht = round1(temp + r.nextDouble(-3.0, 3.0));
            double hf = round1(ht + r.nextDouble(-2.0, 2.0));
            double hw = round1(r.nextDouble(0.0, 30.0));
            double hv = round1(r.nextDouble(5.0, 50.0));
            double hp = round1(r.nextDouble(0.0, 2.0));
            double hpress = round1(r.nextDouble(980.0, 1030.0));
            double huv = round1(r.nextDouble(0.0, 10.0));
            String hcond = hp > 0.2 ? "Rain" : (huv > 6.0 ? "Clear" : "Partly Cloudy");
            hourly.add(new HourlyPoint(t, ht, hf, hw, hv, hp, hpress, huv, hcond));
        }

        List<DailyPoint> daily = new ArrayList<>();
        LocalDate today = LocalDate.now();
        for (int d = 0; d < 10; d++) {
            LocalDate date = today.plusDays(d);
            double dMax = round1(temp + r.nextDouble(0.0, 5.0));
            double dMin = round1(temp - r.nextDouble(0.0, 5.0));
            double dPrec = round1(r.nextDouble(0.0, 6.0));
            double dWind = round1(r.nextDouble(10.0, 40.0));
            String dCond = dPrec > 1.0 ? "Rain" : r.nextDouble() > 0.7 ? "Overcast" : "Clear";
            daily.add(new DailyPoint(date, dMin, dMax, dPrec, dWind, dCond));
        }

        return new WeatherSnapshot(current, hourly, daily);
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }
}
