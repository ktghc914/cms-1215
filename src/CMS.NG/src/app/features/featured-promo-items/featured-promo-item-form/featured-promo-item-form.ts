import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MessageService } from 'primeng/api';
import { AutoCompleteCompleteEvent, AutoCompleteModule } from 'primeng/autocomplete';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { Observable, catchError, map, of } from 'rxjs';

import { httpErrorMessage } from '../../../core/http-error';
import { LookupService } from '../../../core/lookup.service';
import { RowAuditBadgeComponent } from '../../../core/row-audit/row-audit-badge';
import {
  FeaturedPromoItem,
  FeaturedPromoItemCopy,
  FeaturedPromoItemRequest,
  PromotionLookup,
} from '../featured-promo-item.model';
import { FeaturedPromoItemService } from '../featured-promo-item.service';

/** Rejects values that are only whitespace (Validators.required accepts '  '). */
const notBlank = Validators.pattern(/\S/);

/** The PromoCode box holds typed text until it resolves to a Promotion2 row. */
type PromoValue = PromotionLookup | string | null;

function isPromotion(value: PromoValue): value is PromotionLookup {
  return typeof value === 'object' && value !== null && typeof value.pkid === 'number';
}

/** Valid only once the PromoCode has been looked up (picked or resolved): that sets Promotion_pkid. */
function promotionResolved(control: AbstractControl<PromoValue>): ValidationErrors | null {
  const value = control.value;
  if (isPromotion(value)) return null;
  return typeof value === 'string' && value.trim() ? { unresolved: true } : { required: true };
}

/**
 * Inline Edit / New form for one (day, center, slot) position of the FeaturedPromoItem list.
 * Edit when `item` is given; otherwise New, optionally prefilled from a Copy (`initial`).
 */
@Component({
  selector: 'app-featured-promo-item-form',
  imports: [
    RowAuditBadgeComponent,
    ReactiveFormsModule,
    AutoCompleteModule,
    ButtonModule,
    InputTextModule,
  ],
  templateUrl: './featured-promo-item-form.html',
  styleUrl: './featured-promo-item-form.scss',
})
export class FeaturedPromoItemForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(FeaturedPromoItemService);
  private readonly lookups = inject(LookupService);
  private readonly messages = inject(MessageService);

  /** 'yyyy-MM-dd' */
  readonly scheduleOn = input.required<string>();
  readonly trainingCenterPkid = input.required<number>();
  readonly slot = input.required<number>();
  /** Existing item → Edit; null → New. */
  readonly item = input<FeaturedPromoItem | null>(null);
  /** Copied values for Paste (New only). */
  readonly initial = input<FeaturedPromoItemCopy | null>(null);

  readonly saved = output<void>();
  readonly cancelled = output<void>();

  readonly isEdit = computed(() => !!this.item());
  /** pkid for the 異動紀錄 badge (the template's #item ref shadows item()); null for a new item. */
  readonly auditPkid = computed(() => this.item()?.pkid ?? null);
  readonly saving = signal(false);
  readonly suggestions = signal<PromotionLookup[]>([]);

  /** Unique per position so several labels on the page never share an id. */
  protected readonly idPrefix = computed(() => `fpi-${this.scheduleOn()}-${this.slot()}`);

  readonly form = this.fb.group({
    promo: this.fb.control<PromoValue>(null, [promotionResolved]),
    topic: this.fb.nonNullable.control('', [Validators.required, notBlank, Validators.maxLength(100)]),
    description: this.fb.nonNullable.control('', [
      Validators.required,
      notBlank,
      Validators.maxLength(300),
    ]),
  });

  ngOnInit(): void {
    const item = this.item();
    const initial = this.initial();
    if (item) {
      this.form.setValue({
        promo: {
          pkid: item.promotionPkid,
          promoCode: item.promotion?.promoCode ?? String(item.promotionPkid),
          topic: null,
          description: null,
        },
        topic: item.topic,
        description: item.description,
      });
    } else if (initial) {
      this.form.setValue({
        promo: initial.promotion,
        topic: initial.topic,
        description: initial.description,
      });
    }
  }

  showError(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || control.dirty);
  }

  /** autocomplete completeMethod: PromoCodes containing the typed text. */
  search(event: AutoCompleteCompleteEvent): void {
    const keyword = (event.query ?? '').trim();
    if (!keyword) {
      this.suggestions.set([]);
      return;
    }
    this.lookups.promotions(keyword).subscribe({
      next: (rows) => this.suggestions.set(rows),
      error: () => this.suggestions.set([]),
    });
  }

  /** A PromoCode was picked from the list: that sets Promotion_pkid. */
  select(promotion: PromotionLookup): void {
    this.form.controls.promo.setValue(promotion);
    this.prefill(promotion);
  }

  /** On blur, typed text that is an exact PromoCode resolves without picking from the list. */
  resolveTyped(): void {
    this.resolve().subscribe();
  }

  save(): void {
    this.resolve().subscribe((promotion) => {
      if (this.form.invalid || !promotion) {
        this.form.markAllAsTouched();
        return;
      }
      this.submit(promotion);
    });
  }

  cancel(): void {
    this.cancelled.emit();
  }

  /**
   * Current Promotion2 row: the picked one, or the typed text looked up by exact code.
   * An unknown code leaves the control invalid ({ unresolved }).
   */
  private resolve(): Observable<PromotionLookup | null> {
    const control = this.form.controls.promo;
    const value = control.value;
    if (isPromotion(value)) return of(value);
    const code = typeof value === 'string' ? value.trim() : '';
    if (!code) return of(null);

    return this.lookups.promotionByCode(code).pipe(
      map((promotion) => {
        // Only take it if the user hasn't typed or picked something else meanwhile.
        if (control.value === value) {
          control.setValue(promotion);
          this.prefill(promotion);
        }
        return promotion;
      }),
      catchError(() => {
        control.markAsTouched();
        return of(null);
      }),
    );
  }

  /** Fills Topic / Description from Promotion2 only where they are still empty. */
  private prefill(promotion: PromotionLookup): void {
    const { topic, description } = this.form.controls;
    if (!topic.value.trim() && promotion.topic) topic.setValue(promotion.topic.slice(0, 100));
    if (!description.value.trim() && promotion.description) {
      description.setValue(promotion.description.slice(0, 300));
    }
  }

  private submit(promotion: PromotionLookup): void {
    const value = this.form.getRawValue();
    const item = this.item();
    const request: FeaturedPromoItemRequest = {
      pkid: item?.pkid ?? 0, // IDENTITY: ignored on create
      scheduleOn: item?.scheduleOn ?? this.scheduleOn(),
      trainingCenterPkid: item?.trainingCenterPkid ?? this.trainingCenterPkid(),
      slot: item?.slot ?? this.slot(),
      promotionPkid: promotion.pkid,
      topic: value.topic.trim(),
      description: value.description.trim(),
    };

    this.saving.set(true);
    const call: Observable<unknown> = item ? this.service.update(request) : this.service.create(request);
    call.subscribe({
      next: () => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: '已儲存', detail: promotion.promoCode });
        this.saved.emit();
      },
      error: (err) => {
        this.saving.set(false);
        this.messages.add({ severity: 'error', summary: '儲存失敗', detail: httpErrorMessage(err) });
      },
    });
  }
}
