import { Component, computed, input } from '@angular/core';
import {
  getCarrossagePrintLines,
  type CarrossagePrintValues,
} from './carrossage-print-layout';

@Component({
  selector: 'app-carrossage-print-page-3',
  standalone: true,
  styleUrl: './carrossage-print-page.css',
  templateUrl: './carrossage-print-page-3.html',
})
export class CarrossagePrintPage3 {
  readonly values = input.required<CarrossagePrintValues>();
  readonly calibrationMode = input(false);
  readonly lines = computed(() =>
    getCarrossagePrintLines('page3', this.values(), this.calibrationMode()),
  );
}
