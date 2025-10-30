package com.example.weather.web.controller;

import com.example.weather.core.model.WeatherSnapshot;
import com.example.weather.web.strategy.OpenMeteoStrategy;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

@RestController
@RequestMapping("/api")
public class ApiController {

    private final OpenMeteoStrategy openMeteo;

    public ApiController(OpenMeteoStrategy openMeteo) {
        this.openMeteo = openMeteo;
    }

    @GetMapping("/last")
    public Mono<WeatherSnapshot> last() {
        return Mono.fromCallable(openMeteo::fetch)
                .subscribeOn(Schedulers.boundedElastic());
    }

    @GetMapping("/forecast")
    public Mono<WeatherSnapshot> forecast(@RequestParam("lat") double lat,
                                          @RequestParam("lon") double lon) {
        return Mono.fromCallable(() -> openMeteo.fetchFor(lat, lon))
                .subscribeOn(Schedulers.boundedElastic());
    }
}
