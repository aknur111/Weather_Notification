package com.example.weather.core.model;

import java.time.Instant;

public record HourlyPoint(Instant time, double tempC, double feelsLikeC, double windKph, double visibilityKm, double precipitationMm, double pressureHpa, double uvIndex, String condition) {}
