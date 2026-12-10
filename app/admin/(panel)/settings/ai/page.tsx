import { AiSettingsForm } from "@/components/admin/ai/ai-settings-form";
import { Card, PageHeader } from "@/components/admin/ui";
import { requireUser } from "@/lib/server/admin-auth";
import { aiConfigured, aiModel, getAiSettings, priceConfig } from "@/lib/server/ai/client";
import { externalCheckConfigured } from "@/lib/server/originality";
import { stockProviders } from "@/lib/server/stock-images";

const Row = ({ label, ok, children }: { label: string; ok: boolean; children: React.ReactNode }) => (
  <li className="flex items-start gap-3 border-t border-line py-3 first:border-0 first:pt-0">
    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ok ? "bg-emerald-500" : "bg-[#c4c8ce]"}`} aria-hidden />
    <span className="min-w-0">
      <span className="font-medium text-text">{label}</span>
      <span className="block text-xs text-subtle">{children}</span>
    </span>
  </li>
);

export default async function AiSettingsPage() {
  await requireUser("team.manage");
  const settings = await getAiSettings();
  const stock = stockProviders();
  const price = priceConfig();
  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-5 py-10 sm:px-8 lg:grid-cols-[1fr_360px]">
      <div className="min-w-0 space-y-6">
        <PageHeader title="AI settings" sub="Usage limits for the AI writer and assistant. API keys are read from server environment variables and never sent to the browser." />
        <Card>
          <AiSettingsForm settings={settings} />
        </Card>
      </div>
      <Card title="Integrations" className="h-fit lg:mt-16">
        <ul className="text-sm text-muted">
          <Row label="OpenAI" ok={aiConfigured()}>
            {aiConfigured() ? `Connected · model ${aiModel()}` : "Set OPENAI_API_KEY (and optionally OPENAI_MODEL)."}
          </Row>
          <Row label="Cost tracking" ok={price.input !== null && price.output !== null}>
            {price.input !== null && price.output !== null ? `$${price.input} / $${price.output} per 1M input/output tokens` : "Set OPENAI_INPUT_PRICE_PER_1M and OPENAI_OUTPUT_PRICE_PER_1M to estimate costs. Tokens are tracked either way."}
          </Row>
          <Row label="Stock photos" ok={stock.enabled.length > 0}>
            {stock.enabled.length ? `${stock.enabled.join(", ")} · default ${stock.default}` : "Set PEXELS_API_KEY and/or UNSPLASH_ACCESS_KEY."}
          </Row>
          <Row label="External plagiarism check" ok={externalCheckConfigured()}>
            {externalCheckConfigured() ? "Configured (Originality.ai-compatible API)." : "Optional. Set PLAGIARISM_API_KEY. The internal duplicate check works without it."}
          </Row>
        </ul>
        <p className="mt-4 text-xs text-subtle">Changing environment variables needs a redeploy or server restart.</p>
      </Card>
    </main>
  );
}
