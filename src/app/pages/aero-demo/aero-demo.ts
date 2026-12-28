import { Component, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

type DemoMode = 'light' | 'dark';
type DemoClockFace = 'digital' | 'analog';
type DemoToastTone = 'info' | 'error';

interface DemoListItem {
  id: number;
  title: string;
  meta: string;
  status: string;
  inactive?: boolean;
}

interface DemoTile {
  label: string;
  image: string;
}

const HOUR_NUMBERS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((hour, index) => {
  const angle = ((index * 30 - 90) * Math.PI) / 180;
  return {
    hour,
    x: 100 + Math.cos(angle) * 70,
    y: 100 + Math.sin(angle) * 70,
  };
});

const MINUTE_MARKS = Array.from({ length: 60 }, (_, index) => index);

@Component({
  selector: 'app-aero-demo',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './aero-demo.html',
  styleUrl: './aero-demo.scss',
})
export class AeroDemo implements OnDestroy {
  readonly mode = signal<DemoMode>('light');
  readonly clockFace = signal<DemoClockFace>('analog');
  readonly dialogOpen = signal(false);
  readonly menuOpen = signal(false);
  readonly toastText = signal<string | null>(null);
  readonly toastTone = signal<DemoToastTone>('info');

  readonly minuteMarks = MINUTE_MARKS;
  readonly hourNumbers = HOUR_NUMBERS;

  sampleText = 'Glass panel input';
  sampleErrorText = 'bad@';
  sampleSelect = 'option-a';
  sampleNotes = 'Scroll inside this box to preview the glossy Aero scrollbar thumb in both light and dark modes.';
  sampleKind: 'in' | 'out' | 'free' = 'in';

  readonly tiles: DemoTile[] = [
    { label: 'Work', image: '/icons/3d/work.png' },
    { label: 'Filelink', image: '/icons/3d/filelink.png' },
    { label: 'Settings', image: '/icons/3d/settings.png' },
    { label: 'Ledger', image: '/icons/3d/savings.png' },
  ];

  readonly rows: DemoListItem[] = [
    {
      id: 1,
      title: 'Quarterly Attendance Summary',
      meta: 'Updated 2026-12-28 10:20',
      status: 'Active',
    },
    {
      id: 2,
      title: 'Filelink Portal Release Notes',
      meta: 'Updated 2026-12-27 18:05',
      status: 'Active',
    },
    {
      id: 3,
      title: 'Legacy Broadcast Preset',
      meta: 'Updated 2026-11-12 09:40',
      status: 'Inactive',
      inactive: true,
    },
  ];

  private toastTimerId = 0;

  ngOnDestroy(): void {
    window.clearTimeout(this.toastTimerId);
  }

  setMode(mode: DemoMode): void {
    this.mode.set(mode);
  }

  setClockFace(face: DemoClockFace): void {
    this.clockFace.set(face);
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  closeMenu(): void {
    this.menuOpen.set(false);
  }

  openDialog(): void {
    this.dialogOpen.set(true);
  }

  closeDialog(): void {
    this.dialogOpen.set(false);
  }

  showToast(message: string, tone: DemoToastTone): void {
    window.clearTimeout(this.toastTimerId);
    this.toastTone.set(tone);
    this.toastText.set(message);
    this.toastTimerId = window.setTimeout(() => {
      this.toastText.set(null);
    }, 3200);
  }

  dismissToast(): void {
    window.clearTimeout(this.toastTimerId);
    this.toastText.set(null);
  }
}
