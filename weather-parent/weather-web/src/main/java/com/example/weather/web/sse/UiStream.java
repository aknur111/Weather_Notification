package com.example.weather.web.sse;

import com.example.weather.core.model.WeatherSnapshot;
import reactor.core.publisher.Sinks;

public class UiStream {
    public final Sinks.Many<WeatherSnapshot> sink =
            Sinks.many().multicast().directBestEffort();
}
