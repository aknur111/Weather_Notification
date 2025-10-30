package com.example.weather.core.strategy;

import com.example.weather.core.model.WeatherSnapshot;

public interface UpdateStrategy {
    WeatherSnapshot fetch();
}
