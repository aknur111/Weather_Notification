package com.example.weather.core.factory;

import com.example.weather.core.decorator.LoggingStrategyDecorator;
import com.example.weather.core.strategy.UpdateStrategy;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

public class UpdateStrategyFactory {
    private final Map<String, Supplier<UpdateStrategy>> registry = new ConcurrentHashMap<>();

    public void register(String key, Supplier<UpdateStrategy> supplier){
        registry.put(key.toLowerCase(), supplier);
    }

    public UpdateStrategy create(String key){
        Supplier<UpdateStrategy> s = registry.get(key.toLowerCase());
        if(s==null) throw new IllegalArgumentException("Unknown strategy: "+key);
        return new LoggingStrategyDecorator(s.get());
    }
}
