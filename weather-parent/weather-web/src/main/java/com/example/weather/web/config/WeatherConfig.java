package com.example.weather.web.config;

import com.example.weather.core.decorator.LoggingStrategyDecorator;
import com.example.weather.core.factory.UpdateStrategyFactory;
import com.example.weather.core.station.WeatherStation;
import com.example.weather.core.strategy.BatchCachedStrategy;
import com.example.weather.core.strategy.ManualInputStrategy;
import com.example.weather.core.strategy.RealTimeSensorPollingStrategy;
import com.example.weather.core.strategy.UpdateStrategy;
import com.example.weather.web.sse.UIObserver;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class WeatherConfig {

    @Bean public RealTimeSensorPollingStrategy realTime() {
        return new RealTimeSensorPollingStrategy();
    }
    @Bean public BatchCachedStrategy batch() {
        return new BatchCachedStrategy();
    }
    @Bean public ManualInputStrategy manual() {
        return new ManualInputStrategy();
    }

    @Bean
    public UpdateStrategyFactory strategyFactory(RealTimeSensorPollingStrategy rt,
                                                 BatchCachedStrategy batch,
                                                 ManualInputStrategy manual) {
        UpdateStrategyFactory f = new UpdateStrategyFactory();
        f.register("realtime", () -> rt);
        f.register("batch",    () -> batch);
        f.register("manual",   () -> manual);
        return f;
    }

    @Bean
    public WeatherStation station(UpdateStrategyFactory factory,
                                  UIObserver uiObserver) {
        UpdateStrategy initial = new LoggingStrategyDecorator(factory.create("realtime"));
        WeatherStation ws = new WeatherStation(initial);
        ws.attach(uiObserver);
        return ws;
    }
}
