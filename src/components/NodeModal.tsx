import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import type { SpeedNode } from "../types";

interface NodeModalProps {
  nodes: SpeedNode[];
  onClose: () => void;
  onSave: (node: SpeedNode) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const EMPTY_FORM = {
  name: "",
  region: "Custom",
  downloadUrl: "",
  uploadUrl: "",
  pingUrl: "",
  notes: "",
};

export function NodeModal({ nodes, onClose, onSave, onDelete }: NodeModalProps) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const customNodes = nodes.filter((n) => !n.isBuiltin);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim() || !form.downloadUrl.trim()) {
      setError("请填写节点名称与下行测速 URL");
      return;
    }
    setSaving(true);
    try {
      await onSave({
        id: "",
        name: form.name.trim(),
        region: form.region.trim() || "Custom",
        category: "custom",
        downloadUrl: form.downloadUrl.trim(),
        downloadUrls: [],
        uploadUrl: form.uploadUrl.trim() || null,
        pingUrl: form.pingUrl.trim() || form.downloadUrl.trim(),
        isBuiltin: false,
        supportsUpload: Boolean(form.uploadUrl.trim()),
        notes: form.notes.trim(),
      });
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55">
      <div
        className="w-full max-w-lg rounded-xl border popover-shadow overflow-hidden"
        style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
      >
        <div
          className="h-11 px-4 border-b flex items-center justify-between"
          style={{ backgroundColor: "var(--sidebar)", borderColor: "var(--border)" }}
        >
          <span className="text-xs font-semibold">自定义测速节点</span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:opacity-80 cursor-pointer"
            style={{ color: "var(--fg-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto slim-scroll">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <label className="col-span-2 block space-y-1 text-xs">
                <span style={{ color: "var(--fg-muted)" }}>节点名称 *</span>
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="例如：家庭 NAS 测速"
                  className="w-full h-8 px-2.5 rounded-md border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--fg)",
                  }}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span style={{ color: "var(--fg-muted)" }}>区域标签</span>
                <input
                  value={form.region}
                  onChange={(e) => setForm({ ...form, region: e.target.value })}
                  placeholder="LAN / HK"
                  className="w-full h-8 px-2.5 rounded-md border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--fg)",
                  }}
                />
              </label>
            </div>

            <label className="block space-y-1 text-xs">
              <span style={{ color: "var(--fg-muted)" }}>下行测速 URL（GET） *</span>
              <input
                value={form.downloadUrl}
                onChange={(e) => setForm({ ...form, downloadUrl: e.target.value })}
                placeholder="https://example.com/100MB.bin"
                className="w-full h-8 px-2.5 rounded-md border text-xs font-mono outline-none"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                  color: "var(--fg)",
                }}
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1 text-xs">
                <span style={{ color: "var(--fg-muted)" }}>上行 URL（POST，可选）</span>
                <input
                  value={form.uploadUrl}
                  onChange={(e) => setForm({ ...form, uploadUrl: e.target.value })}
                  placeholder="留空则仅测下行"
                  className="w-full h-8 px-2.5 rounded-md border text-xs font-mono outline-none"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--fg)",
                  }}
                />
              </label>
              <label className="block space-y-1 text-xs">
                <span style={{ color: "var(--fg-muted)" }}>延迟探测 URL（可选）</span>
                <input
                  value={form.pingUrl}
                  onChange={(e) => setForm({ ...form, pingUrl: e.target.value })}
                  placeholder="默认复用下行 URL"
                  className="w-full h-8 px-2.5 rounded-md border text-xs font-mono outline-none"
                  style={{
                    backgroundColor: "var(--surface)",
                    borderColor: "var(--border)",
                    color: "var(--fg)",
                  }}
                />
              </label>
            </div>

            {error && (
              <div
                className="text-xs px-2.5 py-1.5 rounded-md border"
                style={{
                  borderColor: "var(--err)",
                  color: "var(--err)",
                  backgroundColor: "var(--surface)",
                }}
              >
                {error}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="matte-btn h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                {saving ? "保存中…" : "添加节点"}
              </button>
            </div>
          </form>

          <div className="border-t pt-3 space-y-2" style={{ borderColor: "var(--border)" }}>
            <div className="text-xs font-semibold">已添加的自定义节点（{customNodes.length}）</div>
            {customNodes.length === 0 ? (
              <div className="text-xs py-3 text-center" style={{ color: "var(--fg-subtle)" }}>
                暂无自定义节点，可添加内网测速服务或自建 Nginx 端点
              </div>
            ) : (
              <div className="space-y-1.5">
                {customNodes.map((n) => (
                  <div
                    key={n.id}
                    className="px-3 py-2 rounded-lg border flex items-center justify-between gap-2"
                    style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {n.name}{" "}
                        <span className="font-mono text-[11px]" style={{ color: "var(--fg-subtle)" }}>
                          [{n.region}]
                        </span>
                      </div>
                      <div
                        className="text-[11px] font-mono truncate mt-0.5"
                        style={{ color: "var(--fg-muted)" }}
                      >
                        {n.downloadUrl}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDelete(n.id)}
                      className="p-1.5 rounded-md hover:opacity-80 cursor-pointer shrink-0"
                      style={{ color: "var(--err)" }}
                      title="删除节点"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
