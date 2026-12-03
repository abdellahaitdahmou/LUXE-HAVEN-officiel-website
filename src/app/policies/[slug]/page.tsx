"use client";

import React from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { useTranslation } from "@/lib/translations";
import { ArrowLeft, Shield } from "lucide-react";

export default function PolicySlugPage() {
  const params = useParams();
  const slug = (params?.slug as string) || "terms";
  const { t, locale } = useTranslation();

  const policiesEn: Record<string, { title: string; category: string; content: string[] }> = {
    terms: {
      category: "Legal & Booking Terms",
      title: "General Terms of Service",
      content: [
        "1. Direct Booking Agreement: By completing a reservation through Luxe Haven, the guest enters into a direct rental agreement subject to Moroccan hospitality regulations and local authority requirements.",
        "2. Check-in & Identification: In accordance with Moroccan hotel and vacation rental laws, all adult guests must present valid identification (Passport for international travelers or Carte Nationale d'Identité for Moroccan citizens).",
        "3. Occupancy: The number of occupants must not exceed the capacity declared at checkout. Unauthorized parties or unregistered overnight visitors are strictly prohibited and may result in immediate cancellation without refund.",
        "4. Direct Bank Transfer Settlement: Reservations are held for 24 hours pending settlement in Moroccan Dirham (MAD) via Direct Bank Transfer (Virement Bancaire / RIB-IBAN) with 0% gateway fees.",
      ],
    },
    "mixed-groups": {
      category: "Moroccan Hospitality Compliance",
      title: "Moroccan Mixed Group Policy & Regulations",
      content: [
        "1. Moroccan Statutory Requirements: In strict adherence to Moroccan family and penal legislation, mixed-gender groups comprising two or more individuals where at least one guest holds Moroccan citizenship must provide a legally certified marriage certificate upon arrival.",
        "2. Foreign Guests: International travelers of non-Moroccan nationality are welcomed without marriage certificate requirements.",
        "3. Transparency: Luxe Haven ensures all incoming Moroccan guests are informed prior to payment to ensure smooth, respectful, and fully compliant check-ins.",
      ],
    },
    cancellation: {
      category: "Reservations & Refunds",
      title: "Firm Cancellation & Refund Policy",
      content: [
        "1. 24-Hour Transfer Hold: Reservations awaiting bank transfer confirmation may be cancelled free of charge at any time, immediately releasing the dates.",
        "2. 30+ Days Before Check-In (100% Refund): Paid reservations cancelled at least 30 days prior to the scheduled 15:00 check-in receive a full 100% refund.",
        "3. 14–29 Days Before Check-In (50% Refund): Paid reservations cancelled between 14 and 29 days prior to check-in receive a 50% refund of the total stay amount.",
        "4. Less Than 14 Days Before Check-In (Non-Refundable): Cancellations made fewer than 14 days before check-in are non-refundable (0% refund).",
        "5. Refund Processing & Self-Service Edits: Guests may edit stay dates or cancel directly from their Stay Pass. Approved refunds are wired back via bank transfer within 3 to 5 business banking days.",
      ],
    },
  };

  const policiesFr: Record<string, { title: string; category: string; content: string[] }> = {
    terms: {
      category: "Conditions Juridiques & Réservations",
      title: "Conditions Générales de Vente & d'Utilisation",
      content: [
        "1. Contrat de réservation directe : En effectuant une réservation sur Luxe Haven, le voyageur conclut un contrat direct de location saisonnière régi par la réglementation touristique marocaine et les autorités locales compétentes.",
        "2. Arrivée & Justificatif d'identité : Conformément à la législation marocaine sur les hébergements touristiques, chaque voyageur majeur doit impérativement présenter une pièce d'identité officielle en cours de validité (Passeport pour les ressortissants étrangers, Carte Nationale d'Identité pour les citoyens marocains).",
        "3. Capacité d'accueil : Le nombre de personnes hébergées ne doit en aucun cas dépasser la capacité contractuelle déclarée. Les fêtes et réceptions non autorisées ainsi que la présence de visiteurs nocturnes non enregistrés sont strictement interdites et entraînent la résiliation immédiate du séjour sans indemnité.",
        "4. Règlement par Virement Bancaire Direct : Les réservations sont maintenues pendant 24 heures en attente du règlement en Dirhams Marocains (MAD) par virement bancaire (RIB / IBAN) sans frais de passerelle.",
      ],
    },
    "mixed-groups": {
      category: "Réglementation Marocaine",
      title: "Réglementation des Groupes Mixtes Marocains",
      content: [
        "1. Dispositions légales marocaines : En stricte conformité avec le Code de la Famille et la législation marocaine, les couples mixtes comprenant au moins un citoyen marocain doivent obligatoirement présenter un acte de mariage officiel lors du check-in.",
        "2. Voyageurs internationaux : Les ressortissants étrangers ne détenant pas la nationalité marocaine ne sont soumis à aucune exigence de certificat de mariage.",
        "3. Transparence et sérénité : Luxe Haven informe expressément sa clientèle en amont du paiement afin d'assurer un accueil fluide, respectueux et parfaitement conforme à la loi.",
      ],
    },
    cancellation: {
      category: "Réservations & Remboursements",
      title: "Politique d'Annulation Ferme & Remboursements",
      content: [
        "1. Maintien 24h sans paiement : Toute réservation en attente de virement bancaire peut être annulée gratuitement à tout moment, libérant immédiatement les dates.",
        "2. 30 jours ou plus avant l'arrivée (100% remboursé) : Les réservations payées annulées au moins 30 jours avant l'heure d'arrivée (15h00) bénéficient d'un remboursement intégral à 100%.",
        "3. Entre 14 et 29 jours avant l'arrivée (50% remboursé) : Les réservations payées annulées entre 14 et 29 jours avant l'arrivée bénéficient d'un remboursement de 50% du montant total.",
        "4. Moins de 14 jours avant l'arrivée (Non remboursable) : Toute annulation effectuée moins de 14 jours avant le check-in n'est pas remboursable (0%).",
        "5. Modifications & Virements de remboursement : Les voyageurs peuvent modifier leurs dates ou annuler directement depuis leur Pass Séjour. Les remboursements sont effectués par virement bancaire sous 3 à 5 jours ouvrés.",
      ],
    },
  };

  const policiesAr: Record<string, { title: string; category: string; content: string[] }> = {
    terms: {
      category: "الشروط القانونية والحجز",
      title: "الشروط العامة للخدمة والحجز",
      content: [
        "1. عقد الحجز المباشر: بإتمام الحجز عبر منصة لوكس هافن، يدخل الضيف في عقد إيجار سياحي مباشر خاضع للقوانين المغربية المنظمة للإيواء السياحي.",
        "2. تسجيل الوصول وإثبات الهوية: امتثالاً للقوانين الفندقية المغربية، يجب على كل ضيف بالغ تقديم وثيقة هوية رسمية صالحة (جواز السفر للأجانب، أو بطاقة التعريف الوطنية للمغاربة).",
        "3. الطاقة الاستيعابية: يمنع تجاوز عدد الضيوف المصرح بهم أثناء الحجز. الحفلات والزوار غير المسجلين ممنوعون منعاً باتاً تحت طائلة إلغاء الحجز الفوري دون تعويض.",
        "4. الدفع عبر التحويل البنكي المباشر: يتم حجز التواريخ لمدة 24 ساعة في انتظار إتمام الدفع بالدرهم المغربي (MAD) عبر التحويل البنكي المباشر (RIB / IBAN) بدون أي رسوم إضافية.",
      ],
    },
    "mixed-groups": {
      category: "الامتثال للقانون المغربي",
      title: "قوانين وضوابط المجموعات المختلطة بالمغرب",
      content: [
        "1. المتطلبات القانونية المغربية: امتثالاً لمدونة الأسرة والقوانين المغربية الجاري بها العمل، يُشترط على المجموعات المختلطة التي تضم مواطناً مغربياً الإدلاء بعقد زواج قانوني ساري المفعول عند الوصول.",
        "2. الضيوف الأجانب: يُعفى المسافرون الأجانب من غير حاملي الجنسية المغربية من هذا الشرط.",
        "3. الشفافية والالتزام: تحرص لوكس هافن على إبلاغ الضيوف مسبقاً قبل إتمام الدفع لضمان وصول سلس ومحترم للقوانين.",
      ],
    },
    cancellation: {
      category: "الحجوزات والاسترجاع",
      title: "سياسة الإلغاء الصارمة واسترداد الأموال",
      content: [
        "1. حجز مبدئي لمدة 24 ساعة: يمكن إلغاء الحجوزات التي لا تزال في انتظار التحويل البنكي مجاناً في أي وقت، مع تحرير التواريخ فوراً.",
        "2. قبل 30 يوماً أو أكثر من الوصول (استرجاع 100%): يتم استرداد المبلغ كاملاً بنسبة 100% للحجوزات المدفوعة الملغاة قبل 30 يوماً على الأقل من موعد تسجيل الوصول (15:00).",
        "3. قبل 14 إلى 29 يوماً من الوصول (استرجاع 50%): يتم استرداد 50% من إجمالي قيمة الإقامة للحجوزات المدفوعة الملغاة خلال هذه الفترة.",
        "4. أقل من 14 يوماً قبل الوصول (غير قابل للاسترداد): الحجوزات الملغاة قبل أقل من 14 يوماً من تسجيل الوصول غير قابلة للاسترداد (0%).",
        "5. التعديل الذاتي وطريقة الاسترجاع: يمكن للضيوف تعديل التواريخ أو الإلغاء مباشرة من بطاقة الإقامة الخاصة بهم. يتم تحويل المبالغ المستردة عبر التحويل البنكي خلال 3 إلى 5 أيام عمل.",
      ],
    },
  };

  const policies = locale === "fr" ? policiesFr : locale === "ar" ? policiesAr : policiesEn;
  const current = policies[slug] || policies.terms;

  return (
    <div className="min-h-screen bg-brand-ivory flex flex-col justify-between">
      <Navbar />

      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 w-full flex-1 space-y-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-brand-bronze hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t.common.backToHome}</span>
        </Link>

        <div className="space-y-2">
          <span className="text-xs uppercase tracking-[0.2em] font-bold text-brand-bronze block">
            {current.category}
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-brand-charcoal">
            {current.title}
          </h1>
          <p className="text-xs text-brand-taupe">
            {locale === "fr"
              ? "Dernière mise à jour : Novembre 2026 • Luxe Haven Maroc"
              : locale === "ar"
              ? "آخر تحديث: نونبر 2026 • لوكس هافن المغرب"
              : "Last updated: November 2026 • Luxe Haven Morocco"}
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-brand-stone p-8 sm:p-10 space-y-6 shadow-xs text-xs sm:text-sm text-brand-taupe leading-relaxed">
          {current.content.map((paragraph, idx) => (
            <p key={idx} className="pb-4 border-b border-brand-stone/40 last:border-0 last:pb-0">
              {paragraph}
            </p>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}
