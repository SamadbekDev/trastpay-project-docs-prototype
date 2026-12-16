export interface YamlTemplate {
  id: string;
  name: string;
  description: string;
  yaml: string;
}

export const SAMPLE_YAML_TEMPLATES: YamlTemplate[] = [
  {
    id: 'notification-service',
    name: 'Notification Service (SMS / Push)',
    description: 'SMS, Push va Email bildirishnomalarni yuborish uchun OpenAPI 3.1 shablon',
    yaml: `openapi: 3.1.0
info:
  title: TrastPay Notification Service
  version: "1.3.0"
  description: SMS, Firebase Push va Telegram bot xabarnomalarini yuborish API.
servers:
  - url: https://api.trastpay.uz/notifications/v1
tags:
  - name: Messages
    description: Xabarnoma yuborish
  - name: Templates
    description: Xabar shablonlari
paths:
  /messages/sms:
    post:
      tags: [Messages]
      summary: SMS xabar yuborish
      operationId: sendSms
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [phone, text]
              properties:
                phone:
                  type: string
                  example: "+998901234567"
                text:
                  type: string
                  example: "TrastPay: To'lov muvaffaqiyatli amalga oshirildi."
                priority:
                  type: string
                  enum: [HIGH, NORMAL]
                  example: HIGH
      responses:
        "202":
          description: Navbatga qo'shildi
          content:
            application/json:
              example:
                messageId: "msg_982110"
                status: "QUEUED"
  /messages/push:
    post:
      tags: [Messages]
      summary: Mobile Push bildirishnoma yuborish
      operationId: sendPush
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                userId:
                  type: string
                  example: "usr_44102"
                title:
                  type: string
                  example: "Yangi o'tkazma"
                body:
                  type: string
                  example: "Hisobingizga 150,000 UZS tushdi"
      responses:
        "200":
          description: Push yuborildi
  /templates:
    get:
      tags: [Templates]
      summary: Mavjud shablonlar ro'yxati
      operationId: listTemplates
      responses:
        "200":
          description: Shablonlar
          content:
            application/json:
              example:
                templates:
                  - code: "OTP_LOGIN"
                    lang: "uz"
                    body: "Tasdiqlash kodi: {{code}}"
`,
  },
  {
    id: 'kyc-verification',
    name: 'KYC / MyID Verification API',
    description: 'Foydalanuvchi shaxsini tasdiqlash (MyID / FaceID) OpenAPI shabloni',
    yaml: `openapi: 3.1.0
info:
  title: TrastPay KYC & MyID API
  version: "2.0.0"
  description: Mijozlarni identifikatsiya qilish va AML tekshiruv xizmati.
servers:
  - url: https://api.trastpay.uz/kyc/v2
tags:
  - name: Verification
    description: Identifikatsiya jarayoni
paths:
  /verifications:
    post:
      tags: [Verification]
      summary: MyID sessiyasini boshlash
      operationId: startKyc
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                pinfl:
                  type: string
                  example: "31504951234567"
                birthDate:
                  type: string
                  format: date
                  example: "1995-04-15"
      responses:
        "201":
          description: KYC sessiyasi yaratildi
          content:
            application/json:
              example:
                verificationId: "kyc_5512"
                status: "PENDING_LIVENESS"
  /verifications/{verificationId}:
    get:
      tags: [Verification]
      summary: KYC holatini tekshirish
      operationId: getKycStatus
      parameters:
        - name: verificationId
          in: path
          required: true
          schema:
            type: string
            example: "kyc_5512"
      responses:
        "200":
          description: KYC natijasi
          content:
            application/json:
              example:
                verificationId: "kyc_5512"
                status: "VERIFIED"
                level: "FULL"
`,
  },
];
