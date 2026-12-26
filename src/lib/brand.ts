/** Nome do aplicativo dos motoristas. Troque aqui para mudar em todo o site. */
export const APP_NAME = "MotoristaLog";
/** Nome do serviço de ajudantes. Usa o mesmo aplicativo. */
export const HELPER_NAME = "AjudanteLog";

/** WhatsApp comercial, com DDD. Troque aqui para mudar em todo o site. */
const WHATSAPP = "77999950981";
export const whatsappLabel = WHATSAPP.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
export const whatsappLink = (text: string) => `https://wa.me/55${WHATSAPP}?text=${encodeURIComponent(text)}`;
