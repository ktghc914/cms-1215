import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TabsModule } from 'primeng/tabs';
import { TooltipModule } from 'primeng/tooltip';

import { addDays, parseIsoDate, startOfWeek, toIsoDate, today } from '../../../core/date.util';
import { httpErrorMessage } from '../../../core/http-error';
import { LookupService } from '../../../core/lookup.service';
import { FeaturedPromoItemForm } from '../featured-promo-item-form/featured-promo-item-form';
import {
  FeaturedPromoItem,
  FeaturedPromoItemCopy,
  MAX_SLOT,
  MIN_SLOT,
  SLOTS,
  TrainingCenterLookup,
} from '../featured-promo-item.model';
import { FeaturedPromoItemService } from '../featured-promo-item.service';

export const FILTERS_KEY = 'featured-promo-item-list-filters';
export const CLIPBOARD_KEY = 'featured-promo-item-clipboard';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** Tab + week, kept across visits in session storage. */
interface Filters {
  trainingCenterPkid: number | null;
  /** Monday, 'yyyy-MM-dd' */
  weekOf: string | null;
}

/** One (day, slot) position: an item, or empty. */
export interface SlotRow {
  slot: number;
  item: FeaturedPromoItem | null;
}

export interface DayGroup {
  /** 'yyyy-MM-dd' */
  date: string;
  /** '3/16 (一)' */
  label: string;
  slots: SlotRow[];
}

/** The position whose inline form is open; `initial` carries pasted values. */
interface Editing {
  date: string;
  slot: number;
  initial: FeaturedPromoItemCopy | null;
}

function load<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const shortDate = (d: Date) => `${d.getMonth() + 1}/${d.getDate()}`;

@Component({
  selector: 'app-featured-promo-item-list',
  imports: [ButtonModule, TabsModule, TooltipModule, FeaturedPromoItemForm],
  templateUrl: './featured-promo-item-list.html',
  styleUrl: './featured-promo-item-list.scss',
})
export class FeaturedPromoItemList implements OnInit {
  private readonly service = inject(FeaturedPromoItemService);
  private readonly lookups = inject(LookupService);
  private readonly confirm = inject(ConfirmationService);
  private readonly messages = inject(MessageService);

  readonly minSlot = MIN_SLOT;
  readonly maxSlot = MAX_SLOT;

  readonly centers = signal<TrainingCenterLookup[]>([]);
  readonly activeCenter = signal<number | null>(null);
  /** Monday of the shown week. */
  readonly weekStart = signal<Date>(startOfWeek(today()));
  readonly items = signal<FeaturedPromoItem[]>([]);
  readonly loading = signal(false);
  /** A slot move is in flight; + / − are disabled until it lands. */
  readonly moving = signal(false);
  readonly editing = signal<Editing | null>(null);
  readonly clipboard = signal<FeaturedPromoItemCopy | null>(load(CLIPBOARD_KEY, null));

  /** '2026/3/16 – 3/22' */
  readonly weekLabel = computed(() => {
    const monday = this.weekStart();
    return `${monday.getFullYear()}/${shortDate(monday)} – ${shortDate(addDays(monday, 6))}`;
  });

  readonly isThisWeek = computed(
    () => toIsoDate(this.weekStart()) === toIsoDate(startOfWeek(today())),
  );

  /** Monday–Sunday, each with slots 1–3 filled from the loaded items. */
  readonly days = computed<DayGroup[]>(() => {
    const byKey = new Map(this.items().map((i) => [`${i.scheduleOn}|${i.slot}`, i]));
    return Array.from({ length: 7 }, (_, n) => {
      const day = addDays(this.weekStart(), n);
      const date = toIsoDate(day)!;
      return {
        date,
        label: `${shortDate(day)} (${WEEKDAYS[day.getDay()]})`,
        slots: SLOTS.map((slot) => ({ slot, item: byKey.get(`${date}|${slot}`) ?? null })),
      };
    });
  });

  readonly activeCenterName = computed(
    () => this.centers().find((c) => c.pkid === this.activeCenter())?.name ?? '',
  );

  ngOnInit(): void {
    const saved = load<Filters>(FILTERS_KEY, { trainingCenterPkid: null, weekOf: null });
    const savedWeek = parseIsoDate(saved.weekOf);
    if (savedWeek) this.weekStart.set(startOfWeek(savedWeek));

    this.lookups.trainingCenters().subscribe({
      next: (centers) => {
        this.centers.set(centers);
        const keep = centers.some((c) => c.pkid === saved.trainingCenterPkid);
        this.activeCenter.set(keep ? saved.trainingCenterPkid : (centers[0]?.pkid ?? null));
        this.search();
      },
      error: (err) =>
        this.messages.add({ severity: 'error', summary: '讀取上課地點失敗', detail: httpErrorMessage(err) }),
    });
  }

  /** Loads the shown week for the active tab and remembers both. */
  search(): void {
    const center = this.activeCenter();
    if (center === null) return;
    const weekOf = toIsoDate(this.weekStart())!;
    sessionStorage.setItem(FILTERS_KEY, JSON.stringify({ trainingCenterPkid: center, weekOf } satisfies Filters));

    this.loading.set(true);
    this.service.query({ trainingCenterPkid: center, weekOf }).subscribe({
      next: (rows) => {
        // Ignore a late answer for a tab / week the user has already left.
        if (center !== this.activeCenter() || weekOf !== toIsoDate(this.weekStart())) return;
        this.items.set(rows);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.messages.add({ severity: 'error', summary: '查詢失敗', detail: httpErrorMessage(err) });
      },
    });
  }

  /** p-tabs valueChange: filter TrainingCenter_pkid. */
  selectCenter(value: string | number | undefined): void {
    const pkid = Number(value);
    if (value === undefined || pkid === this.activeCenter()) return;
    this.activeCenter.set(pkid);
    this.items.set([]);
    this.editing.set(null);
    this.search();
  }

  previousWeek(): void {
    this.goToWeek(addDays(this.weekStart(), -7));
  }

  nextWeek(): void {
    this.goToWeek(addDays(this.weekStart(), 7));
  }

  thisWeek(): void {
    this.goToWeek(startOfWeek(today()));
  }

  isEditing(date: string, slot: number): boolean {
    const e = this.editing();
    return !!e && e.date === date && e.slot === slot;
  }

  /** Edit on a filled row edits it; on an empty row it opens an empty New form. */
  edit(date: string, slot: number): void {
    this.editing.set({ date, slot, initial: null });
  }

  /** Paste (empty rows): New form with the copied values. */
  paste(date: string, slot: number): void {
    const copied = this.clipboard();
    if (!copied) return;
    this.editing.set({ date, slot, initial: structuredClone(copied) });
  }

  copy(item: FeaturedPromoItem): void {
    const copied: FeaturedPromoItemCopy = {
      promotion: {
        pkid: item.promotionPkid,
        promoCode: item.promotion?.promoCode ?? String(item.promotionPkid),
        topic: null,
        description: null,
      },
      topic: item.topic,
      description: item.description,
    };
    this.clipboard.set(copied);
    sessionStorage.setItem(CLIPBOARD_KEY, JSON.stringify(copied));
    this.messages.add({ severity: 'info', summary: '已複製', detail: `${copied.promotion.promoCode}：可在空白欄位貼上` });
  }

  /** `+` moves the item down a slot (1 → 2), `−` up (2 → 1); it swaps with the item already there. */
  move(item: FeaturedPromoItem, delta: 1 | -1): void {
    const target = item.slot + delta;
    if (target < MIN_SLOT || target > MAX_SLOT || this.moving()) return;

    this.moving.set(true);
    this.editing.set(null);
    this.service.moveToSlot(item.pkid, target).subscribe({
      next: () => {
        this.moving.set(false);
        this.search();
      },
      error: (err) => {
        this.moving.set(false);
        this.messages.add({ severity: 'error', summary: '移動失敗', detail: httpErrorMessage(err) });
        this.search();
      },
    });
  }

  confirmDelete(item: FeaturedPromoItem): void {
    this.confirm.confirm({
      header: '刪除上稿項目',
      message:
        `確定要刪除主代碼 <b>${item.pkid}</b>：${item.scheduleOn} 第 ${item.slot} 欄` +
        `「${item.promotion?.promoCode ?? item.promotionPkid}」？`,
      icon: 'pi pi-exclamation-triangle',
      acceptButtonProps: { label: '刪除', severity: 'danger' },
      rejectButtonProps: { label: '取消', severity: 'secondary', outlined: true },
      accept: () => this.delete(item),
    });
  }

  onSaved(): void {
    this.editing.set(null);
    this.search();
  }

  onCancelled(): void {
    this.editing.set(null);
  }

  private delete(item: FeaturedPromoItem): void {
    this.service.delete(item.pkid).subscribe({
      next: () => {
        this.messages.add({ severity: 'success', summary: '已刪除', detail: item.promotion?.promoCode });
        this.search();
      },
      error: (err) =>
        this.messages.add({ severity: 'error', summary: '刪除失敗', detail: httpErrorMessage(err) }),
    });
  }

  private goToWeek(monday: Date): void {
    if (toIsoDate(monday) === toIsoDate(this.weekStart())) return;
    this.weekStart.set(monday);
    this.items.set([]);
    this.editing.set(null);
    this.search();
  }
}
