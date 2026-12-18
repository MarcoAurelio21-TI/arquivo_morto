// smoke-test.mjs
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve('data/casos/casos.json');
if (!fs.existsSync(file)) {
  console.error('❌ data/casos/casos.json não encontrado');
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const erros = [];

if (!Array.isArray(data.arquivos)) {
  erros.push('campo "arquivos" ausente');
} else {
  const ids = new Set();
  data.arquivos.forEach((f, i) => {
    if (!f.id) erros.push(`arquivo[${i}] sem id`);
    else if (ids.has(f.id)) erros.push(`id duplicado: ${f.id}`);
    else ids.add(f.id);

    if (!f.titulo) erros.push(`${f.id}: sem título`);

    const temDesbloqueio =
      f.senha ||
      f.checksum_correto ||
      f.totp_seed ||
      f.pergunta_seguranca ||
      f.deletado;

    if (f.status_inicial === 'bloqueado' && !temDesbloqueio) {
      erros.push(`${f.id}: bloqueado sem mecanismo de desbloqueio`);
    }
    if (f.oculto_na_lista && !(f.palavras_chave || []).length) {
      erros.push(`${f.id}: oculto sem palavras-chave`);
    }
  });
}

if (data.arquivos && data.arquivos.length < 6) {
  erros.push('menos de 6 arquivos');
}
const ocultos = (data.arquivos || []).filter(f => f.oculto_na_lista).length;
if (ocultos < 1) erros.push('nenhum arquivo oculto');

if (erros.length) {
  console.error('❌ Smoke test falhou:');
  erros.forEach(e => console.error(' -', e));
  process.exit(1);
} else {
  console.log(
    `✅ Smoke test OK — ${data.arquivos.length} arquivos, ${ocultos} oculto(s), caso "${data.titulo}"`
  );
}