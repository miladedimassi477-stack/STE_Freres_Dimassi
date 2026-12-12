package com.stedimassi.workspace.plateau;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlateauGeneralDevisRepository extends JpaRepository<PlateauGeneralDevis, Long> {
    List<PlateauGeneralDevis> findAllByOrderByDevisDateDescIdDesc();

    boolean existsByDevisNumberIgnoreCase(String devisNumber);

}
