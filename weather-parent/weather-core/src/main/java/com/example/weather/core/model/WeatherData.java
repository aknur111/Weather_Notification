package com.example.weather.core.model;

import java.time.Instant;

public record WeatherData(String locationName, double latitude, double longitude, double tempC, double feelsLikeC, String condition, double humidity, double pressureHpa, double windKph, double windGustKph, double visibilityKm, double uvIndex, double precipitationMm, Instant sunrise, Instant sunset, Instant moonrise, Instant moonset, String moonPhase, double moonIllumination, Instant ts) {}
