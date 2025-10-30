package com.example.weather.web.config;

import com.example.weather.core.station.WeatherStation;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class Warmup {
    @Bean
    ApplicationRunner prime(WeatherStation station){
        return args -> { try { station.tick(); } catch (Exception ignored) {} };
    }
}
