import { Injectable } from '@nestjs/common';
import { Subject, type Observable } from 'rxjs';

export type TxKind =
  | 'request_open'
  | 'request_close'
  | 'request_mulligan'
  | 'cancel_request'
  | 'faucet'
  | 'lp_deposit'
  | 'lp_withdraw';

export interface TxSettledEvent {
  txId: string;
  signature: string;
  wallet: string;
  kind: TxKind;
  position: string | null;
  status: 'confirmed' | 'failed';
  error?: string;
}

/** In-process bus. A2's Tx module emits after confirmation; A3's executor reacts to request_*. */
@Injectable()
export class TxEventBus {
  private readonly subject = new Subject<TxSettledEvent>();
  readonly events$: Observable<TxSettledEvent> = this.subject.asObservable();

  emit(event: TxSettledEvent): void {
    this.subject.next(event);
  }
}
