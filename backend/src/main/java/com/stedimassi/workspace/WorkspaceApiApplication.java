package com.stedimassi.workspace;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class WorkspaceApiApplication {
    public static void main(String[] args) {
        SpringApplication.run(WorkspaceApiApplication.class, args);
    }
}
