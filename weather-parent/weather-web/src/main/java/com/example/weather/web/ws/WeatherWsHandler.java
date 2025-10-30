package com.example.weather.web.ws;

import com.example.weather.web.strategy.OpenMeteoStrategy;
import com.example.weather.core.model.WeatherSnapshot;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.socket.WebSocketHandler;
import org.springframework.web.reactive.socket.WebSocketMessage;
import org.springframework.web.reactive.socket.WebSocketSession;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.util.Map;

@Component
public class WeatherWsHandler implements WebSocketHandler {

    private final OpenMeteoStrategy openMeteo;
    private final ObjectMapper mapper = new ObjectMapper();

    public WeatherWsHandler(OpenMeteoStrategy openMeteo) {
        this.openMeteo = openMeteo;
    }

    @Override
    public Mono<Void> handle(WebSocketSession session) {
        return session.receive()
                .flatMap(msg -> onMessage(session, msg))
                .then();
    }

    private Mono<Void> onMessage(WebSocketSession session, WebSocketMessage msg) {
        try {
            Map<?, ?> req = mapper.readValue(msg.getPayloadAsText(), Map.class);

            Object t = req.get("type");
            String type = t == null ? "ping" : String.valueOf(t);

            if ("forecast".equalsIgnoreCase(type)) {
                double lat = toDouble(req.get("lat"), Double.NaN);
                double lon = toDouble(req.get("lon"), Double.NaN);
                if (Double.isNaN(lat) || Double.isNaN(lon)) {
                    return sendText(session, jsonError("bad_request", "lat/lon required"));
                }

                return Mono.fromCallable(() -> openMeteo.fetchFor(lat, lon))
                        .subscribeOn(Schedulers.boundedElastic())
                        .flatMap(snap -> sendText(session, buildPayload(snap)))
                        .onErrorResume(e ->
                                sendText(session, jsonError("forecast_http_500", e.getMessage()))
                        );
            } else {
                return sendText(session, "{\"type\":\"pong\"}");
            }
        } catch (Exception e) {
            return sendText(session, jsonError("bad_request", "invalid json"));
        }
    }

    private Mono<Void> sendText(WebSocketSession session, String text) {
        return session.send(Mono.just(session.textMessage(text)));
    }

    private double toDouble(Object v, double def) {
        if (v == null) return def;
        if (v instanceof Number n) return n.doubleValue();
        try { return Double.parseDouble(String.valueOf(v)); } catch (Exception ignore) { return def; }
    }

    @SuppressWarnings("unchecked")
    private String buildPayload(WeatherSnapshot snap) {
        try {
            Map<String, Object> asMap = mapper.convertValue(snap, Map.class);
            Map<String, Object> cur = (Map<String, Object>) asMap.get("current");

            String title = str(cur.get("locationName"), "Weather");
            String cond  = str(cur.get("condition"), "—");
            long t       = Math.round(num(cur.get("tempC"), 0));
            long wind    = Math.round(num(cur.get("windKph"), 0));
            long uv      = Math.round(num(cur.get("uvIndex"), 0));

            String body = t + "°C, " + cond + " • Wind " + wind + " km/h • UV " + uv;

            return mapper.writeValueAsString(Map.of(
                    "type", "forecast",
                    "title", title,
                    "body", body
            ));
        } catch (Exception e) {
            return "{\"type\":\"forecast\",\"title\":\"Weather\",\"body\":\"—\"}";
        }
    }

    private String str(Object v, String def) {
        return v == null ? def : String.valueOf(v);
    }

    private double num(Object v, double def) {
        if (v == null) return def;
        if (v instanceof Number n) return n.doubleValue();
        try { return Double.parseDouble(String.valueOf(v)); } catch (Exception ignore) { return def; }
    }

    private String jsonError(String code, String msg) {
        try {
            return mapper.writeValueAsString(Map.of(
                    "type", "error",
                    "code", code,
                    "msg", msg == null ? "" : msg
            ));
        } catch (Exception ignore) {
            return "{\"type\":\"error\",\"code\":\"" + code + "\"}";
        }
    }
}
