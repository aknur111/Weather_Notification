package com.example.weather.core.model;

import java.util.List;

public record WeatherSnapshot(WeatherData current, List<HourlyPoint> hourly, List<DailyPoint> daily) {}
