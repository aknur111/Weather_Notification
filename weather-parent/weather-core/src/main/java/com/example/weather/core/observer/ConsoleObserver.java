package com.example.weather.core.observer;

import com.example.weather.core.model.WeatherSnapshot;
import com.example.weather.core.observer.Observer;

public class ConsoleObserver implements Observer {
    private final String name;

    public ConsoleObserver(String name) { this.name = name; }

    @Override public void update(WeatherSnapshot snapshot) {
        var c = snapshot.current();
        System.out.printf("[%s] %s: %s, %.1f°C, wind %.1f km/h%n",
                name,
                c.locationName(),
                c.condition(),
                c.tempC(),
                c.windKph());
    }
}
