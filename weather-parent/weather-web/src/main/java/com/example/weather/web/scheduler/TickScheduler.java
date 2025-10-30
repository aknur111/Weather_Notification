package com.example.weather.web.scheduler;

import com.example.weather.core.station.WeatherStation;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class TickScheduler {
    private static final Logger log = LoggerFactory.getLogger(TickScheduler.class);
    private final WeatherStation station;

    public TickScheduler(WeatherStation station) {
        this.station = station;
    }

    @Scheduled(fixedRate = 30_000L, initialDelay = 2_000L)
    public void tick() {
        try {
            station.tick();
        } catch (Exception e) {
            log.warn("tick failed", e);
        }
    }
}
