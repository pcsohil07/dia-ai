# Privacy-conscious analytics

OFF by default at two layers: server `ANALYTICS_ENABLED=false`, and standalone user consent checkbox in Beauty Profile. Widget requires an explicit host `DIA_AI.analyticsConsent === true`; only enable after obtaining the shopper's consent. No tracking library or remote analytics service was added.

POST /events accepts only:
```
{name, productIds?: [], feedback?: 'helpful'|'not_helpful',
 surface?: 'standalone'|'widget', sessionId?: '<random UUID>'}
```
Allowed names: chat_started, recommendation_shown, product_clicked, add_to_cart, failed_search, recommendation_feedback. IDs must exist in catalog, max 8. Unknown fields, text transcripts and purchase_completed are rejected. Standalone generates a fresh per-tab in-memory UUID, not an identity fingerprint; widget does not supply one. Server can write privacy-limited JSON events to stdout when enabled. Hosting logs need access restrictions and a retention policy; do not accidentally enable request-body logging elsewhere.

Metrics: guide starts, rendered recommendations, product-page intent, no-match events, helpful/not-helpful feedback and adapter-confirmed cart additions. Client events are untrusted telemetry and can be spoofed; they are NOT financial records. Recommendation_shown is a display event, not a sale. Product_clicked is navigation intent, not proof the external page loaded. Add_to_cart occurs only after a configured adapter confirms item/subtotal; no event is emitted in default View-only mode.

No purchase_completed implementation exists because no reliable checkout/order source was supplied. Connect server-verified order events through the actual commerce platform separately; do not accept browser purchase assertions as sales. This upgrade does not claim increased sales or provide revenue attribution. Optional per-tab IDs permit limited same-tab grouping, not cross-device attribution or a complete purchase funnel. Counts can be aggregated from your hosting log sink; no dashboard or durable analytics database was invented.
