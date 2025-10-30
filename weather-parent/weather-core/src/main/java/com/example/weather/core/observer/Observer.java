package com.example.weather.core.observer;

import com.example.weather.core.model.WeatherSnapshot;

public interface Observer {
    void update(WeatherSnapshot snapshot);
}
