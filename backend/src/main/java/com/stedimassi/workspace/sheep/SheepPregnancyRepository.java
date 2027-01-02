package com.stedimassi.workspace.sheep;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface SheepPregnancyRepository extends JpaRepository<SheepPregnancy, Long> {
    List<SheepPregnancy> findAllBySheep_IdInOrderByMatedOnDescIdDesc(List<Long> sheepIds);

    List<SheepPregnancy> findAllBySheep_IdOrderByMatedOnDescIdDesc(Long sheepId);

    boolean existsBySheep_IdAndStatus(Long sheepId, SheepPregnancy.Status status);

    boolean existsBySheep_IdAndStatusAndIdNot(Long sheepId, SheepPregnancy.Status status, Long id);

    void deleteAllBySheep_Id(Long sheepId);
}
