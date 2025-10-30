package com.example.weather.core.model;

import java.time.LocalDate;

public record DailyPoint(LocalDate date, double minC, double maxC, double precipitationMm, double windMaxKph, String condition) {}
