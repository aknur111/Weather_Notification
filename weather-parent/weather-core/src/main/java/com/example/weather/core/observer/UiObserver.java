package com.example.weather.core.observer;

import com.example.weather.core.model.WeatherSnapshot;
import com.example.weather.core.observer.Observer;

import java.util.function.Consumer;

public class UiObserver implements Observer {
    private final Consumer<WeatherSnapshot> sink;
    public UiObserver(Consumer<WeatherSnapshot> sink) {
        this.sink = sink;
    }

    @Override public void update(WeatherSnapshot snapshot) {
        sink.accept(snapshot);
    }
}
