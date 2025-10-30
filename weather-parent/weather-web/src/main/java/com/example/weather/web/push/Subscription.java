package com.example.weather.web.push;

public record Subscription(String endpoint, Keys keys) {
    public record Keys(String p256dh, String auth) {}
}
