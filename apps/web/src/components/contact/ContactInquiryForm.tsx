'use client';

import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Input, Textarea } from '@/components/ui/primitives';
import { ButtonLoader, FormLoader } from '@/components/loading';

export function ContactInquiryForm({
  idPrefix = 'contact',
  includeCityField = false,
  buttonVariant = 'gold',
}: {
  idPrefix?: string;
  includeCityField?: boolean;
  buttonVariant?: 'primary' | 'secondary' | 'gold';
}) {
  const { dict, toast } = useApp();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    cityName: '',
    subject: '',
    message: '',
    consent: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const payload = {
        ...form,
        cityName: form.cityName.trim() || undefined,
        phone: form.phone.trim() || undefined,
      };
      await apiFetch('/cms/contact', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSuccessMsg('Your inquiry has been submitted to the community administration desk.');
      toast('Your inquiry has been submitted to the community office.', 'success');
      setForm({
        fullName: '',
        email: '',
        phone: '',
        cityName: '',
        subject: '',
        message: '',
        consent: false,
      });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to send inquiry right now.';
      setErrorMsg(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor={`${idPrefix}-full-name`} className="block text-xs font-semibold text-[#111D35] mb-1">
            {dict.auth.fullName} *
          </label>
          <Input
            id={`${idPrefix}-full-name`}
            required
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-email`} className="block text-xs font-semibold text-[#111D35] mb-1">
            {dict.auth.email} *
          </label>
          <Input
            id={`${idPrefix}-email`}
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
        </div>
      </div>

      <div className={`grid grid-cols-1 ${includeCityField ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-4`}>
        <div>
          <label htmlFor={`${idPrefix}-phone`} className="block text-xs font-semibold text-[#111D35] mb-1">
            {dict.auth.mobile}
          </label>
          <Input
            id={`${idPrefix}-phone`}
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
          />
        </div>
        {includeCityField && (
          <div>
            <label htmlFor={`${idPrefix}-city`} className="block text-xs font-semibold text-[#111D35] mb-1">
              City / Chapter
            </label>
            <Input
              id={`${idPrefix}-city`}
              placeholder="e.g. Rajkot, Ahmedabad, Surat"
              value={form.cityName}
              onChange={(e) => setForm({ ...form, cityName: e.target.value })}
            />
          </div>
        )}
        <div>
          <label htmlFor={`${idPrefix}-subject`} className="block text-xs font-semibold text-[#111D35] mb-1">
            Subject *
          </label>
          <Input
            id={`${idPrefix}-subject`}
            required
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
          />
        </div>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-message`} className="block text-xs font-semibold text-[#111D35] mb-1">
          Message *
        </label>
        <Textarea
          id={`${idPrefix}-message`}
          rows={includeCityField ? 4 : 3}
          required
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
        />
      </div>

      <label htmlFor={`${idPrefix}-consent`} className="flex items-start gap-2.5 text-xs text-[#17243A] cursor-pointer">
        <input
          id={`${idPrefix}-consent`}
          type="checkbox"
          checked={form.consent}
          onChange={(e) => setForm({ ...form, consent: e.target.checked })}
          className="mt-0.5 h-4 w-4"
        />
        <span>{dict.auth.privacyConsent}</span>
      </label>

      <FormLoader
        loading={submitting}
        loadingText="Sending message..."
        successMessage={successMsg}
        errorMessage={errorMsg}
      />

      <ButtonLoader
        type="submit"
        variant={buttonVariant}
        loading={submitting}
        loadingText="Sending Message..."
      >
        <Send className="h-4 w-4" />
        {dict.portal.submit}
      </ButtonLoader>
    </form>
  );
}
