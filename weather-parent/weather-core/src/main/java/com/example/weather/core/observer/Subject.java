package com.example.weather.core.observer;

import com.example.weather.core.model.WeatherSnapshot;

public interface Subject {
    void attach(Observer o);
    void detach(Observer o);
    void notifyAllObservers(WeatherSnapshot snapshot);
}
