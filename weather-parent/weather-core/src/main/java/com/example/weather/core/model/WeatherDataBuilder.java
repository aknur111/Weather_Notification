package com.example.weather.core.model;

import java.time.Instant;

public class WeatherDataBuilder {
    private String locationName;
    private Double latitude;
    private Double longitude;
    private Double tempC;
    private Double feelsLikeC;
    private String condition;
    private Double humidity;
    private Double pressureHpa;
    private Double windKph;
    private Double windGustKph;
    private Double visibilityKm;
    private Double uvIndex;
    private Double precipitationMm;
    private Instant sunrise;
    private Instant sunset;
    private Instant moonrise;
    private Instant moonset;
    private String moonPhase;
    private Double moonIllumination;
    private Instant ts;

    public WeatherDataBuilder locationName(String v){
        this.locationName=v; return this;
    }
    public WeatherDataBuilder latitude(double v){
        this.latitude=v; return this;
    }
    public WeatherDataBuilder longitude(double v){
        this.longitude=v; return this;
    }
    public WeatherDataBuilder tempC(double v){
        this.tempC=v; return this;
    }
    public WeatherDataBuilder feelsLikeC(double v){
        this.feelsLikeC=v; return this;
    }
    public WeatherDataBuilder condition(String v){
        this.condition=v; return this;
    }
    public WeatherDataBuilder humidity(double v){
        this.humidity=v; return this;
    }
    public WeatherDataBuilder pressureHpa(double v){
        this.pressureHpa=v; return this;
    }
    public WeatherDataBuilder windKph(double v){
        this.windKph=v; return this;
    }
    public WeatherDataBuilder windGustKph(double v){
        this.windGustKph=v; return this;
    }
    public WeatherDataBuilder visibilityKm(double v){
        this.visibilityKm=v; return this;
    }
    public WeatherDataBuilder uvIndex(double v){
        this.uvIndex=v; return this;
    }
    public WeatherDataBuilder precipitationMm(double v){
        this.precipitationMm=v; return this;
    }
    public WeatherDataBuilder sunrise(Instant v){
        this.sunrise=v; return this;
    }
    public WeatherDataBuilder sunset(Instant v){
        this.sunset=v; return this;
    }
    public WeatherDataBuilder moonrise(Instant v){
        this.moonrise=v; return this;
    }
    public WeatherDataBuilder moonset(Instant v){
        this.moonset=v; return this;
    }
    public WeatherDataBuilder moonPhase(String v){
        this.moonPhase=v; return this;
    }
    public WeatherDataBuilder moonIllumination(double v){
        this.moonIllumination=v; return this;
    }
    public WeatherDataBuilder ts(Instant v){
        this.ts=v; return this;
    }

    public WeatherData build(){
        if(latitude==null || longitude==null) throw new IllegalArgumentException("coords");
        if(tempC==null || tempC<-90 || tempC>70) throw new IllegalArgumentException("temp");
        if(humidity==null || humidity<0 || humidity>100) throw new IllegalArgumentException("humidity");
        if(pressureHpa==null || pressureHpa<300 || pressureHpa>1100) throw new IllegalArgumentException("pressure");
        if(uvIndex==null || uvIndex<0) throw new IllegalArgumentException("uv");
        return new WeatherData(locationName==null?"":locationName, latitude, longitude, feelsLikeC==null?tempC:tempC, feelsLikeC==null?tempC:feelsLikeC, condition==null?"":condition, humidity, pressureHpa, windKph==null?0:windKph, windGustKph==null?0:windGustKph, visibilityKm==null?0:visibilityKm, uvIndex, precipitationMm==null?0:precipitationMm, sunrise, sunset, moonrise, moonset, moonPhase==null?"":moonPhase, moonIllumination==null?0:moonIllumination, ts==null?java.time.Instant.now():ts);
    }
}
