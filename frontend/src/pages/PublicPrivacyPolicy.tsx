import React from "react";
import { ShieldCheck, MapPin, Camera, Database, Mail, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

export const PublicPrivacyPolicy: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#F6FAF7] text-[#0B2B26] font-sans py-8 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-[#163832] text-white rounded-3xl p-6 sm:p-8 shadow-lg space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#235347] text-[#DAF1DE] text-xs font-bold uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            <span>Privacy Policy</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Nexus Inspect — Field Operations App
          </h1>
          <p className="text-sm text-[#DAF1DE]/90 leading-relaxed">
            Package ID: <span className="font-mono font-bold">com.nexus.fieldinspector</span> · Effective Date: December 28, 2026
          </p>
        </div>

        <div className="bg-white border border-[#235347]/20 rounded-3xl p-6 sm:p-8 shadow-xs space-y-6 text-sm leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-lg font-extrabold text-[#0B2B26]">1. Overview</h2>
            <p className="text-[#235347]">
              Nexus Inspect is an enterprise field-inspection mobile application operated for authorized field inspectors,
              site managers, and operations teams using Nexus CRM. This Privacy Policy explains how the app collects,
              uses, stores, and protects information when performing site feasibility surveys and dispatch duties.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-extrabold text-[#0B2B26]">2. Permissions &amp; Data Collected</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="p-4 rounded-2xl bg-[#F6FAF7] border border-[#235347]/15 space-y-1.5">
                <div className="flex items-center gap-2 font-extrabold text-[#0B2B26]">
                  <MapPin className="w-4 h-4 text-[#163832]" />
                  <span>Location Data (Fine &amp; Coarse GPS)</span>
                </div>
                <p className="text-xs text-[#235347]">
                  Used only while you are actively using the app to display your route on the Dispatch Map,
                  capture accurate client gate coordinates during surveys, and estimate travel and haulage distances.
                  Location is never tracked for advertising or sold to third parties.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#F6FAF7] border border-[#235347]/15 space-y-1.5">
                <div className="flex items-center gap-2 font-extrabold text-[#0B2B26]">
                  <Camera className="w-4 h-4 text-[#163832]" />
                  <span>Camera &amp; Photo Library</span>
                </div>
                <p className="text-xs text-[#235347]">
                  Used solely when you capture or attach site inspection photographs (such as gate access,
                  waste storage areas, and terrain hazards) for engineering and SLA verification records.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#F6FAF7] border border-[#235347]/15 space-y-1.5">
              <div className="flex items-center gap-2 font-extrabold text-[#0B2B26]">
                <Database className="w-4 h-4 text-[#163832]" />
                <span>Account, Inspection &amp; Offline Storage Data</span>
              </div>
              <p className="text-xs text-[#235347]">
                We store your authorized staff name, corporate email, authentication token, assigned site
                inspection reports, and temporary offline drafts/photos (stored locally on your device via IndexedDB
                and local storage until network connectivity resumes and files sync securely over HTTPS).
              </p>
            </div>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-extrabold text-[#0B2B26]">3. How We Use &amp; Share Data</h2>
            <ul className="list-disc pl-5 space-y-1.5 text-[#235347]">
              <li>Dispatching assigned field surveys, calculating shortest routes, and logging SLA audit trails.</li>
              <li>Uploading inspection evidence over encrypted HTTPS to authorized Nexus CRM storage (including S3-compatible private buckets).</li>
              <li>Generating commercial quotations and operational safety assessments for client industrial sites.</li>
              <li>Nexus Inspect displays no third-party advertisements and never sells personal data.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-extrabold text-[#0B2B26]">4. Data Retention, Security &amp; Deletion</h2>
            <p className="text-[#235347]">
              All API traffic is encrypted in transit using TLS/HTTPS. Account credentials are protected by role-based
              access controls and signed tokens. Operational audit records are retained according to enterprise contract
              compliance rules. Authorized users or administrators may request account deactivation or personal data
              deletion at any time using the contact below.
            </p>
          </section>

          <section className="space-y-2 pt-2 border-t border-[#235347]/15">
            <h2 className="text-lg font-extrabold text-[#0B2B26] flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#163832]" />
              <span>5. Contact Us</span>
            </h2>
            <p className="text-[#235347]">
              For privacy inquiries, data export, or account deletion requests, contact the Nexus Operations &amp; Security Team at{" "}
              <a href="mailto:support@volvitech.com" className="font-bold text-[#163832] underline">
                support@volvitech.com
              </a>.
            </p>
          </section>

          <div className="pt-2">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#DAF1DE] hover:bg-[#DAF1DE]/80 text-[#0B2B26] text-xs font-bold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PublicPrivacyPolicy;
