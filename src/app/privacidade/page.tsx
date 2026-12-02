import Link from "next/link";
import { ArrowLeft, Lock, ShieldCheck, Sprout } from "lucide-react";
import {
  CURRENT_PRIVACY_POLICY_VERSION,
  getPrivacyContactEmail,
  PRIVACY_POLICY_LAST_UPDATED_PT,
  STALE_PENDING_DAYS,
} from "@/lib/security/privacy";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function PrivacidadePage() {
  const contactEmail = getPrivacyContactEmail();

  return (
    <div className="min-h-dvh bg-background px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="sm" render={<Link href="/" />}>
            <ArrowLeft className="size-4" />
            Voltar ao Semeia
          </Button>
          <Badge variant="secondary">
            Versão {CURRENT_PRIVACY_POLICY_VERSION}
          </Badge>
        </div>

        <header className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="flex size-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <Sprout className="size-5" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Política de Privacidade e LGPD
              </h1>
              <p className="text-xs text-muted-foreground">
                Última atualização: {PRIVACY_POLICY_LAST_UPDATED_PT} · Lei nº
                13.709/2018 (LGPD)
              </p>
            </div>
          </div>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 text-primary" />
              1. Finalidade e Dados Pessoais Sensíveis
            </CardTitle>
            <CardDescription>
              Transparência reforçada para dados ligados à sua caminhada
              espiritual.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p>
              O <strong className="text-foreground">Semeia</strong> é um
              aplicativo privado entre amigos dedicado ao hábito de leitura
              bíblica e desafios em grupo. Por registrar leituras bíblicas,
              versículos destacados e reflexões espirituais, parte dessas
              informações pode revelar{" "}
              <strong className="text-foreground">convicção religiosa</strong>,
              classificada pela LGPD (Art. 5º, II e Art. 11) como{" "}
              <strong className="text-foreground">dado pessoal sensível</strong>.
            </p>
            <p>
              Por isso, tratamos esses dados exclusivamente mediante seu{" "}
              <strong className="text-foreground">
                consentimento explícito e destacado
              </strong>{" "}
              no cadastro (com registro de versão e data/hora do aceite) e
              estritamente para operar os desafios dos quais você escolher
              participar.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              2. Quais dados coletamos (Minimização)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm leading-relaxed text-muted-foreground">
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong className="text-foreground">Conta e acesso:</strong>{" "}
                endereço de e-mail, nome de exibição, senha (armazenada apenas
                em formato criptografado/hash), status de aprovação e registro
                de consentimento.
              </li>
              <li>
                <strong className="text-foreground">Preferências:</strong>{" "}
                tradução bíblica preferida, tema claro/escuro e foto de perfil
                opcional.
              </li>
              <li>
                <strong className="text-foreground">
                  Leituras e interações:
                </strong>{" "}
                capítulos lidos, check-ins publicados nos desafios que você
                selecionar, reflexões, versículos destacados, reações,
                comentários e fotos opcionais.
              </li>
            </ul>
            <p className="pt-1">
              <strong className="text-foreground">
                Zero rastreadores publicitários:
              </strong>{" "}
              não utilizamos pixels de anúncios, venda de dados nem scripts de
              rastreamento comportamental de terceiros.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Lock className="size-4 text-primary" />
              3. Privacidade por Padrão e Segurança de Mídias
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
            <p>
              <strong className="text-foreground">Grupos privados:</strong> seus
              check-ins, reflexões, comentários e fotos de check-in são visíveis
              exclusivamente para participantes autenticados e aprovados do
              mesmo desafio.
            </p>
            <p>
              <strong className="text-foreground">
                E-mail e histórico pessoal protegidos:
              </strong>{" "}
              seu endereço de e-mail, registros de consentimento e leituras
              pessoais não publicadas em um desafio{" "}
              <strong className="text-foreground">nunca são exibidos</strong>{" "}
              para outros participantes ou administradores de desafio. O e-mail
              fica visível apenas a você e ao administrador da plataforma para
              aprovação de acesso.
            </p>
            <p>
              <strong className="text-foreground">
                Remoção de localização (EXIF/GPS):
              </strong>{" "}
              todas as fotos de perfil e de check-in são validadas e
              reprocessadas no servidor para remover metadados da câmera e
              coordenadas GPS antes do armazenamento privado, sendo servidas
              apenas por links temporários assinados.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              4. Retenção, Descarte e Direitos do Titular (Art. 18)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
            <p>
              Mantemos seus dados apenas enquanto sua conta estiver ativa no
              aplicativo. Solicitações de cadastro pendentes há mais de{" "}
              <strong className="text-foreground">
                {STALE_PENDING_DAYS} dias
              </strong>{" "}
              ou recusadas são revisadas e podem ser eliminadas definitivamente
              (apagando perfil e credencial) pelo administrador da plataforma.
            </p>
            <p>
              Você pode exercer a qualquer momento os direitos garantidos pela
              LGPD — confirmação de tratamento, acesso, correção de dados
              incompletos, revogação do consentimento e eliminação definitiva da
              conta e dados — entrando em contato diretamente com o controlador:
            </p>
            <div className="rounded-2xl bg-secondary/50 px-4 py-3 text-sm font-medium text-foreground">
              Canal de Privacidade (Controlador):{" "}
              <a
                href={`mailto:${contactEmail}`}
                className="text-primary underline underline-offset-4"
              >
                {contactEmail}
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
