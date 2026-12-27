import React from 'react';
import { Container } from '../ui/Container';
import { SectionHeader } from '../ui/SectionHeader';
import { Badge } from '../ui/Badge';
import { SeverityBadge } from './SeverityBadge';
import { ShieldAlert, Cpu } from 'lucide-react';

export function SpotlightCards() {
  return (
    <section className="py-20 sm:py-28 bg-surface" aria-labelledby="spotlight-heading">
      <Container>
        <SectionHeader
          monoLabel="ARTIFACT SAMPLES"
          headingRegular="Sample Deliverables &"
          headingItalic="Technical Findings"
          description="Explore the precision of our engineering reports and technical security documentation."
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Spotlight Card 1 */}
          <div className="p-6 sm:p-8 rounded-xl bg-white border border-border shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-red" />
                  <span className="text-xs font-mono text-slate uppercase tracking-wider">
                    Finding Sample
                  </span>
                </div>
                <Badge variant="red-soft">
                  Illustrative sample
                </Badge>
              </div>

              <div className="flex items-center gap-3 mb-3">
                <SeverityBadge level="CRITICAL" />
                <span className="text-xs font-mono text-slate">VULN-2026-0412</span>
              </div>

              <h3 className="font-heading text-xl font-bold text-ink mb-3">
                Broken Object-Level Authorization in Tenant API Gateway
              </h3>

              <p className="text-slate text-sm leading-relaxed mb-6">
                Direct object references in the organization export handler allowed unauthenticated cross-tenant metadata inspection. Proof-of-concept steps and tested token validation patch supplied.
              </p>

              <div className="p-3.5 rounded-lg bg-surface/70 border border-border font-mono text-xs text-ink space-y-1 mb-6">
                <div className="text-slate text-[11px] uppercase tracking-wider font-semibold">Recommended Fix</div>
                <div className="text-red font-medium">Verify tenant_id match against signed JWT session claim prior to database query execution.</div>
              </div>
            </div>

            <div className="pt-4 border-t border-border/60 flex items-center justify-between text-xs text-slate font-mono">
              <span>Remediation Status: Resolved</span>
              <span>Scope: Core API</span>
            </div>
          </div>

          {/* Spotlight Card 2 */}
          <div className="p-6 sm:p-8 rounded-xl bg-white border border-border shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-red" />
                  <span className="text-xs font-mono text-slate uppercase tracking-wider">
                    Model Review Sample
                  </span>
                </div>
                <Badge variant="red-soft">
                  Illustrative sample
                </Badge>
              </div>

              <div className="flex items-center gap-3 mb-3">
                <SeverityBadge level="HIGH" />
                <span className="text-xs font-mono text-slate">AI-REVIEW-108</span>
              </div>

              <h3 className="font-heading text-xl font-bold text-ink mb-3">
                Adversarial Prompt Injection via Unsanitized Retrieval Context
              </h3>

              <p className="text-slate text-sm leading-relaxed mb-6">
                RAG pipeline ingested untrusted document fragments directly into the system prompt context without schema boundaries, enabling instruction override. Deterministic parser ruleset provided.
              </p>

              <div className="p-3.5 rounded-lg bg-surface/70 border border-border font-mono text-xs text-ink space-y-1 mb-6">
                <div className="text-slate text-[11px] uppercase tracking-wider font-semibold">Recommended Fix</div>
                <div className="text-red font-medium">Separate document context using structured XML delimiters with token-budget guardrails.</div>
              </div>
            </div>

            <div className="pt-4 border-t border-border/60 flex items-center justify-between text-xs text-slate font-mono">
              <span>Remediation Status: Patched</span>
              <span>Scope: RAG Gateway</span>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
