package com.example.weather.core.strategy;

import com.example.weather.core.model.WeatherSnapshot;

import java.util.concurrent.atomic.AtomicReference;

public class ManualInputStrategy implements com.example.weather.core.strategy.UpdateStrategy {
    private final AtomicReference<WeatherSnapshot> next = new AtomicReference<>();
    public void setNext(WeatherSnapshot snapshot){ next.set(snapshot); }
    @Override public WeatherSnapshot fetch(){
        WeatherSnapshot s = next.getAndSet(null);
        if(s==null) throw new IllegalStateException("No manual data provided");
        return s;
    }
}
