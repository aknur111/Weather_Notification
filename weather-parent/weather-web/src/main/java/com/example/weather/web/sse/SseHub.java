package com.example.weather.web.sse;

import com.example.weather.core.model.WeatherSnapshot;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Sinks;

@Component
public class SseHub {

    private final Sinks.Many<ServerSentEvent<String>> sink =
            Sinks.many().multicast().onBackpressureBuffer();

    private final ObjectMapper om;

    public SseHub(ObjectMapper om) {
        this.om = om;
    }

    public Flux<ServerSentEvent<String>> stream() {
        return sink.asFlux();
    }

    public void send(String event, String data) {
        sink.tryEmitNext(ServerSentEvent.<String>builder(data).event(event).build());
    }

    public void broadcast(WeatherSnapshot snapshot) {
        try {
            String json = om.writeValueAsString(snapshot);
            send("update", json);
        } catch (JsonProcessingException e) {
        }
    }
}
