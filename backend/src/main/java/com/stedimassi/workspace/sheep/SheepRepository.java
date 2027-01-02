package com.stedimassi.workspace.sheep;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface SheepRepository extends JpaRepository<Sheep, Long> {
    List<Sheep> findAllByOrderByTagNumberAsc();

    boolean existsByTagNumberIgnoreCase(String tagNumber);

    boolean existsByTagNumberIgnoreCaseAndIdNot(String tagNumber, Long id);
}
