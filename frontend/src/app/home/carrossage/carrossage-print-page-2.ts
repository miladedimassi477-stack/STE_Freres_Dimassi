import { Component, computed, input } from '@angular/core';
import {
  getCarrossagePrintLines,
  type CarrossagePrintValues,
} from './carrossage-print-layout';

@Component({
  selector: 'app-carrossage-print-page-2',
  standalone: true,
  styleUrl: './carrossage-print-page.css',
  templateUrl: './carrossage-print-page-2.html',
})
export class CarrossagePrintPage2 {
  readonly values = input.required<CarrossagePrintValues>();
  readonly calibrationMode = input(false);
  readonly lines = computed(() =>
    getCarrossagePrintLines('page2', this.values(), this.calibrationMode()),
  );
}
