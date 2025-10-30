// weather-web/.../config/Beans.java
package com.example.weather.web.config;

import com.example.weather.core.factory.UpdateStrategyFactory;
import com.example.weather.core.observer.Observer;
import com.example.weather.core.station.WeatherStation;
import com.example.weather.core.strategy.ManualInputStrategy;
import com.example.weather.core.strategy.UpdateStrategy;
import com.example.weather.web.sse.UIObserver;
import com.example.weather.web.strategy.OpenMeteoStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class Beans {

    @Bean OpenMeteoStrategy openMeteoStrategy() { return new OpenMeteoStrategy(); }
    @Bean ManualInputStrategy manualInputStrategy() { return new ManualInputStrategy(); }

    // фабрика стратегий (имя -> supplier)
    @Bean UpdateStrategyFactory strategyFactory(OpenMeteoStrategy open, ManualInputStrategy manual){
        UpdateStrategyFactory f = new UpdateStrategyFactory();
        f.register("openmeteo", () -> open);
        f.register("manual", () -> manual);
        return f;
    }

    @Bean Observer uiObserver(com.example.weather.web.sse.SseHub hub){
        return new UIObserver(hub);
    }

    @Bean WeatherStation weatherStation(UpdateStrategyFactory factory, Observer uiObserver) {
        UpdateStrategy initial = factory.create("openmeteo");
        WeatherStation ws = new WeatherStation(initial);
        ws.attach(uiObserver);
        return ws;
    }
}
