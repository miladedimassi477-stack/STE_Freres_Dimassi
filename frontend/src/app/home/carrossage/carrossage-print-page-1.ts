import { Component, computed, input } from '@angular/core';
import {
  getCarrossagePrintLines,
  type CarrossagePrintValues,
} from './carrossage-print-layout';

@Component({
  selector: 'app-carrossage-print-page-1',
  standalone: true,
  styleUrl: './carrossage-print-page.css',
  templateUrl: './carrossage-print-page-1.html',
})
export class CarrossagePrintPage1 {
  readonly values = input.required<CarrossagePrintValues>();
  readonly isDraft = input(false);
  readonly calibrationMode = input(false);
  readonly lines = computed(() =>
    getCarrossagePrintLines('page1', this.values(), this.calibrationMode()),
  );
}
