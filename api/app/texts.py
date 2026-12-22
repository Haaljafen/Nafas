"""
Words in the texts contacts receive, English and Arabic. The Arabic is the app's own wording
(app/locales/ar.json); keep the two in step. A contact's language is not known, so every text has both.
"""
DECISION_AR = {"Stay": "ابقَ", "Careful": "احذر", "Leave": "غادر"}
REASON_EN = {
    "air_clean": "The air is clean.", "co2_high": "CO₂ is high.", "pm_rising": "Fine particles are rising fast.",
    "pm_high": "Fine particles are high.", "dust_high": "There is a lot of dust in the air.",
    "gas_high": "Gas or a strong smell is in the air.",
}
REASON_AR = {
    "air_clean": "الهواء نقي.", "co2_high": "ثاني أكسيد الكربون مرتفع.", "pm_rising": "الجسيمات الدقيقة ترتفع بسرعة.",
    "pm_high": "الجسيمات الدقيقة مرتفعة.", "dust_high": "في الهواء غبار كثير.", "gas_high": "في الهواء غاز أو رائحة قوية.",
}
SIMULATED_EN, SIMULATED_AR = "Simulated", "محاكاة"


def reason_en(code: str | None) -> str:
    return REASON_EN.get(code or "", "")


def reason_ar(code: str | None) -> str:
    return REASON_AR.get(code or "", "")


def stop_text(stop_link: str | None) -> str:
    """The last line of every alert: how this contact stops getting them. Empty when there is no link."""
    if not stop_link:
        return ""
    return (f"\nTo stop these alerts: {stop_link}"
            f"\nلإيقاف هذه التنبيهات: {stop_link}")


def escalation_text(device_name: str, reason_code: str | None, link: str, simulated: bool, cleared: bool = False,
                    stop_link: str | None = None) -> str:
    """No "I'm OK" within 2 minutes of a Leave: sent to opted-in contacts.
    `cleared`: the air is already back to normal, so the wording is softer, but they are still told."""
    tag_en, tag_ar = (f"[{SIMULATED_EN}] ", f"[{SIMULATED_AR}] ") if simulated else ("", "")
    if cleared:
        return (
            f"{tag_en}Nafas alert: the air near {device_name} was unsafe. {reason_en(reason_code)} The air has since "
            f"cleared, but they haven't confirmed they're OK. Live status: {link} Nafas does not call emergency "
            "services; if you think they need help, call 999 yourself.\n"
            f"{tag_ar}تنبيه نَفَس: كان الهواء قرب {device_name} غير آمن. {reason_ar(reason_code)} صفا الهواء منذ ذلك "
            f"الحين، لكنه لم يؤكد أنه بخير. الحالة المباشرة: {link} نَفَس لا يتصل بالطوارئ؛ إذا رأيت أنه يحتاج "
            "مساعدة فاتصل بـ 999 بنفسك."
        ) + stop_text(stop_link)
    return (
        f"{tag_en}Nafas alert: the air near {device_name} is unsafe. {reason_en(reason_code)} They have not answered "
        f"for 2 minutes. Live status: {link} Nafas does not call emergency services; if you think they need help, "
        "call 999 yourself.\n"
        f"{tag_ar}تنبيه نَفَس: الهواء قرب {device_name} غير آمن. {reason_ar(reason_code)} لم يردّ منذ دقيقتين. "
        f"الحالة المباشرة: {link} نَفَس لا يتصل بالطوارئ؛ إذا رأيت أنه يحتاج مساعدة فاتصل بـ 999 بنفسك."
    ) + stop_text(stop_link)


def sos_text(device_name: str, link: str, simulated: bool, stop_link: str | None = None) -> str:
    """The user held SOS: sent to opted-in contacts."""
    tag_en, tag_ar = (f"[{SIMULATED_EN}] ", f"[{SIMULATED_AR}] ") if simulated else ("", "")
    return (
        f"{tag_en}Nafas SOS: {device_name} sent an SOS. Live air status: {link} Nafas does not call emergency "
        "services; if you think they need help, call 999 yourself.\n"
        f"{tag_ar}نداء استغاثة من نَفَس: أرسل {device_name} نداء استغاثة. حالة الهواء المباشرة: {link} "
        "نَفَس لا يتصل بالطوارئ؛ إذا رأيت أنه يحتاج مساعدة فاتصل بـ 999 بنفسك."
    ) + stop_text(stop_link)
