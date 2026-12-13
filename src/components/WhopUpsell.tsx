import type { FormEvent } from 'react';
import Badge from './Badge';
import Button from './Button';
import Card from './Card';
import Field from './Field';
import { WHOP_DEMO_LABEL, WHOP_PLAN_NAME, WHOP_PLAN_PRICE } from '../../shared/whop';
import type { WhopAccessResponse } from '../../shared/whop';

export interface WhopUpsellProps {
  response: WhopAccessResponse;
  userInput: string;
  onUserInput: (v: string) => void;
  onCheck: () => void;
  onSimulate: () => void;
  checking?: boolean;
  error?: string | null;
}

/** The line under the form after a real check said "not a member". */
export function upsellNote(response: WhopAccessResponse): string | null {
  if (response.reason === 'not_member') return `That Whop account has no active ${WHOP_PLAN_NAME} membership yet.`;
  if (response.reason === 'unknown_user') return 'Whop has no user by that name. Check the spelling, or use your user_ id.';
  return null;
}

/** Shown in place of the sponsor calculator to a non-member of Backed Partners. */
export default function WhopUpsell({ response, userInput, onUserInput, onCheck, onSimulate, checking = false, error = null }: WhopUpsellProps) {
  const demo = response.source === 'demo';
  const note = upsellNote(response);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onCheck();
  };
  return (
    <Card className="bk-whop-upsell">
      <div className="bk-whop-badges">
        <Badge tone="gold">{WHOP_PLAN_NAME}</Badge>
        {demo ? <Badge tone="dark">{WHOP_DEMO_LABEL}</Badge> : <Badge tone="dark">Membership on Whop</Badge>}
      </div>
      <h2>Unlock the sponsor impact calculator</h2>
      <p>
        {WHOP_PLAN_NAME} is a {WHOP_PLAN_PRICE} plan on Whop for local businesses that sponsor campaigns. Members get the calculator: total cost, profit,
        return and break-even for any match they offer.
      </p>
      {response.checkoutUrl ? (
        <a className="bk-btn bk-btn-gold" href={response.checkoutUrl} target="_blank" rel="noopener noreferrer">
          Join {WHOP_PLAN_NAME} on Whop, {WHOP_PLAN_PRICE}
        </a>
      ) : (
        <p className="bk-l4-muted">The Whop checkout link is not set yet (WHOP_PLAN_ID or WHOP_CHECKOUT_URL).</p>
      )}
      {demo ? (
        <div className="bk-whop-demo">
          <p className="bk-l4-muted">{WHOP_DEMO_LABEL}: no Whop API key is set, so membership is simulated.</p>
          <Button variant="primary" onClick={onSimulate} disabled={checking}>
            Simulate membership ({WHOP_DEMO_LABEL})
          </Button>
        </div>
      ) : (
        <form className="bk-whop-form" onSubmit={submit}>
          <Field
            name="whop-user"
            label="Already a member? Your Whop username"
            hint="We ask Whop, on our server, whether this account holds the plan."
            value={userInput}
            onChange={(e) => onUserInput((e.target as HTMLInputElement).value)}
            autoComplete="username"
            error={error ?? undefined}
          />
          <Button type="submit" variant="primary" disabled={checking || userInput.trim() === ''}>
            {checking ? 'Checking with Whop...' : 'Check my membership'}
          </Button>
          {note ? (
            <p className="bk-l4-muted" role="status">
              {note}
            </p>
          ) : null}
        </form>
      )}
    </Card>
  );
}
