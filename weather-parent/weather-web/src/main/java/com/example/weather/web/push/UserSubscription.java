package com.example.weather.web.push;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data @NoArgsConstructor @AllArgsConstructor
public class UserSubscription {
    private String endpoint;
    private String p256dh;
    private String auth;
    private boolean active;
    private double lat;
    private double lon;
}
