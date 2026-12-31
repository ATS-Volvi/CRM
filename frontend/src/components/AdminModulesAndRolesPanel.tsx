import React, { useEffect, useState } from "react";
import { Shield, Layers, Save, Users, CheckCircle2, AlertCircle } from "lucide-react";
import { apiClient } from "../lib/apiClient";

interface ModuleDef {
  label: string;
  description: string;
  exclusiveRoles: string[];
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  additionalRoles: string[];
  roleDelegationExpiresAt: string | null;
  effectiveRoles: string[];
}

export function AdminModulesAndRolesPanel() {
  const [enabledModules, setEnabledModules] = useState<Record<string, boolean>>({
    site_inspections: true,
    field_service: true,
    campaigns: true,
  });
  const [moduleDefs, setModuleDefs] = useState<Record<string, ModuleDef>>({});
  const [activeRoles, setActiveRoles] = useState<string[]>([]);
  const [allRoles, setAllRoles] = useState<string[]>([]);
  const [roleActAsMap, setRoleActAsMap] = useState<Record<string, string[]>>({});
  const [users, setUsers] = useState<UserRow[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>("");
  const [userExtraRoles, setUserExtraRoles] = useState<string[]>([]);
  const [userExpiry, setUserExpiry] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const showToast = (type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    window.setTimeout(() => setToast(null), 3500);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [modRes, rolesRes] = await Promise.all([
        apiClient.get<any>("/api/v1/system/modules"),
        apiClient.get<any>("/api/v1/system/roles-config"),
      ]);
      setEnabledModules(modRes?.enabledModules || {});
      setModuleDefs(modRes?.moduleDefinitions || {});
      setActiveRoles(modRes?.activeRoles || []);
      setAllRoles(rolesRes?.allRoles || []);
      setRoleActAsMap(rolesRes?.roleActAsMap || {});
      const list: UserRow[] = Array.isArray(rolesRes?.users) ? rolesRes.users : [];
      setUsers(list);
      if (list.length > 0 && !selectedUserId) {
        setSelectedUserId(list[0].id);
        setUserExtraRoles(list[0].additionalRoles || []);
        setUserExpiry(list[0].roleDelegationExpiresAt ? list[0].roleDelegationExpiresAt.slice(0, 10) : "");
      }
    } catch (err: any) {
      showToast("err", err?.response?.data?.error || err?.message || "Failed to load system config.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleToggleModule = async (key: string) => {
    const next = { ...enabledModules, [key]: !enabledModules[key] };
    setSaving(true);
    try {
      const res = await apiClient.put<any>("/api/v1/system/modules", { enabledModules: next });
      setEnabledModules(res.enabledModules);
      setActiveRoles(res.activeRoles);
      showToast("ok", `Module updated — ${res.activeRoles.length} roles currently active.`);
      loadAll();
    } catch (err: any) {
      showToast("err", err?.response?.data?.error || err?.message || "Failed to update module.");
    } finally {
      setSaving(false);
    }
  };

  const toggleRoleActAs = (sourceRole: string, targetRole: string) => {
    setRoleActAsMap((prev) => {
      const cur = new Set(prev[sourceRole] || []);
      if (cur.has(targetRole)) cur.delete(targetRole);
      else cur.add(targetRole);
      return { ...prev, [sourceRole]: Array.from(cur) };
    });
  };

  const handleSaveActAsMap = async () => {
    setSaving(true);
    try {
      await apiClient.put("/api/v1/system/roles-config", { roleActAsMap });
      showToast("ok", "Role 'Act As' rules saved.");
      loadAll();
    } catch (err: any) {
      showToast("err", err?.response?.data?.error || err?.message || "Failed to save role rules.");
    } finally {
      setSaving(false);
    }
  };

  const handleSelectUser = (userId: string) => {
    setSelectedUserId(userId);
    const u = users.find((x) => x.id === userId);
    setUserExtraRoles(u?.additionalRoles || []);
    setUserExpiry(u?.roleDelegationExpiresAt ? u.roleDelegationExpiresAt.slice(0, 10) : "");
  };

  const toggleUserExtraRole = (role: string) => {
    setUserExtraRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleSaveUserRoles = async () => {
    if (!selectedUserId) return;
    setSaving(true);
    try {
      await apiClient.put(`/api/v1/system/users/${selectedUserId}/additional-roles`, {
        additionalRoles: userExtraRoles,
        roleDelegationExpiresAt: userExpiry ? new Date(userExpiry).toISOString() : null,
      });
      showToast("ok", "User extra roles updated.");
      loadAll();
    } catch (err: any) {
      showToast("err", err?.response?.data?.error || err?.message || "Failed to update user roles.");
    } finally {
      setSaving(false);
    }
  };

  const selectedUser = users.find((u) => u.id === selectedUserId);
  const configurableRoles = ["ops_manager", "manager", "hse_officer", "director"];

  if (loading) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 text-xs text-on-surface-variant">
        Loading modules &amp; role configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6 mt-6">
      {toast && (
        <div
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
            toast.type === "ok"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-rose-50 text-rose-800 border border-rose-200"
          }`}
        >
          {toast.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* 1. Pluggable Modules */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-600" />
              Pluggable CRM Modules
            </h3>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Admin-only. Disabling a module automatically marks its exclusive roles inactive without deleting audit history.
            </p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            {activeRoles.length} Active Roles
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {Object.entries(moduleDefs).map(([key, def]) => {
            const on = Boolean(enabledModules[key]);
            return (
              <div
                key={key}
                className={`p-4 rounded-xl border space-y-2 transition-colors ${
                  on ? "bg-emerald-50/40 border-emerald-200" : "bg-slate-50 border-slate-200 opacity-80"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{def.label}</span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleToggleModule(key)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition-colors ${
                      on ? "bg-emerald-600 text-white" : "bg-slate-300 text-slate-700"
                    }`}
                  >
                    {on ? "ON" : "OFF"}
                  </button>
                </div>
                <p className="text-[11px] text-slate-600">{def.description}</p>
                {def.exclusiveRoles.length > 0 && (
                  <p className="text-[10px] font-semibold text-slate-500">
                    Exclusive roles: {def.exclusiveRoles.join(", ")}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Role-Level "Act As" Rules */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
              <Shield className="w-5 h-5 text-blue-600" />
              Role-Level &ldquo;Act As&rdquo; Rules
            </h3>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Let one role also inherit another role&apos;s permissions (e.g. let <code>ops_manager</code> act as <code>hse_officer</code> in smaller branches). Self-approval stays blocked.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveActAsMap}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#163832] hover:bg-[#235347] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            Save Rules
          </button>
        </div>

        <div className="space-y-3">
          {configurableRoles.map((sourceRole) => (
            <div key={sourceRole} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-slate-900 min-w-[130px]">
                {sourceRole}
              </span>
              <span className="text-[11px] text-slate-500">can also act as:</span>
              {["hse_officer", "ops_manager", "site_manager", "technician", "manager"]
                .filter((t) => t !== sourceRole)
                .map((targetRole) => {
                  const checked = Boolean(roleActAsMap[sourceRole]?.includes(targetRole));
                  return (
                    <button
                      key={targetRole}
                      type="button"
                      onClick={() => toggleRoleActAs(sourceRole, targetRole)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                        checked
                          ? "bg-blue-600 text-white border-blue-600"
                          : "bg-white text-slate-600 border-slate-300 hover:border-blue-400"
                      }`}
                    >
                      {targetRole}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
      </div>

      {/* 3. Per-User Extra Roles */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 shadow-sm space-y-4">
        <h3 className="text-lg font-bold text-on-surface flex items-center gap-2">
          <Users className="w-5 h-5 text-indigo-600" />
          Per-User Extra Roles (Temporary Coverage)
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">Select User</label>
            <select
              value={selectedUserId}
              onChange={(e) => handleSelectUser(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email}) — {u.role}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">
              Optional Expiry Date
            </label>
            <input
              type="date"
              value={userExpiry}
              onChange={(e) => setUserExpiry(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
            />
          </div>
        </div>

        {selectedUser && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {allRoles
                .filter((r) => r !== selectedUser.role)
                .map((r) => {
                  const selected = userExtraRoles.includes(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => toggleUserExtraRole(r)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                        selected
                          ? "bg-indigo-600 text-white border-indigo-600"
                          : "bg-white text-slate-600 border-slate-300"
                      }`}
                    >
                      {r}
                    </button>
                  );
                })}
            </div>
            <p className="text-[11px] text-slate-500">
              Current effective roles: <strong className="font-mono">{selectedUser.effectiveRoles.join(", ") || "none"}</strong>
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveUserRoles}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              Save User Roles
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
