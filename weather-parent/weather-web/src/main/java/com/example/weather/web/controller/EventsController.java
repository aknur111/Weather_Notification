package com.example.weather.web.controller;

import com.example.weather.core.model.WeatherSnapshot;
import com.example.weather.web.strategy.OpenMeteoStrategy;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.time.Duration;
import java.time.Instant;

@RestController
public class EventsController {

    private final OpenMeteoStrategy openMeteo;

    public EventsController(OpenMeteoStrategy openMeteo) {
        this.openMeteo = openMeteo;
    }
    @GetMapping(value = "/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<WeatherSnapshot>> events() {

        Flux<ServerSentEvent<WeatherSnapshot>> heartbeat =
                Flux.interval(Duration.ofSeconds(15))
                        .map(tick -> ServerSentEvent.<WeatherSnapshot>builder()
                                .comment("heartbeat " + Instant.now())
                                .build());

        Flux<ServerSentEvent<WeatherSnapshot>> updates =
                Flux.interval(Duration.ZERO, Duration.ofSeconds(30))
                        .flatMap(tick ->
                                Mono.fromCallable(openMeteo::fetch)
                                        .subscribeOn(Schedulers.boundedElastic())
                                        .map(snap -> ServerSentEvent.<WeatherSnapshot>builder()
                                                .id(String.valueOf(Instant.now().toEpochMilli()))
                                                .event("update")
                                                .data(snap)
                                                .build())
                                        .onErrorResume(e -> Mono.just(
                                                ServerSentEvent.<WeatherSnapshot>builder()
                                                        .event("error")
                                                        .comment("sse_error: " + e.getMessage())
                                                        .build()
                                        ))
                        );

        return Flux.merge(heartbeat, updates);
    }
}
