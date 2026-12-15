package com.minefleet;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SmartMineApplication {
    public static void main(String[] args) {
        SpringApplication.run(SmartMineApplication.class, args);
    }
}
