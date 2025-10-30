package com.example.weather.core.decorator;

import com.example.weather.core.model.WeatherSnapshot;
import com.example.weather.core.strategy.UpdateStrategy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public class LoggingStrategyDecorator implements UpdateStrategy {
    private static final Logger log = LoggerFactory.getLogger(LoggingStrategyDecorator.class);
    private final UpdateStrategy delegate;

    public LoggingStrategyDecorator(UpdateStrategy delegate) {
        this.delegate = delegate;
    }

    @Override
    public WeatherSnapshot fetch() {
        long t0 = System.nanoTime();
        WeatherSnapshot s = delegate.fetch();
        long dtMs = (System.nanoTime() - t0) / 1_000_000;
        log.info("Strategy {} fetched in {} ms", delegate.getClass().getSimpleName(), dtMs);
        return s;
    }
}
