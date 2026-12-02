-- Seed: 4 planos curados iniciais do Semeia MVP
INSERT INTO public.reading_plan_templates (slug, title, description, category, total_days, total_chapters)
VALUES
  (
    'ordem-cronologica-365',
    'Ordem Cronológica 365',
    'Leia toda a Bíblia em 1 ano seguindo a linha histórica dos acontecimentos de Gênesis a Apocalipse.',
    'chronological',
    365,
    1189
  ),
  (
    'evangelhos-40',
    'Evangelhos em 40 dias',
    'Caminhe com Jesus por Mateus, Marcos, Lucas e João em 40 dias de leitura diária constante.',
    'thematic',
    40,
    89
  ),
  (
    'sabedoria-31',
    'Sabedoria: Provérbios e Eclesiastes',
    'Um mês mergulhando na sabedoria prática de Provérbios e nas reflexões profundas de Eclesiastes.',
    'thematic',
    31,
    43
  ),
  (
    'parabolas-milagres-21',
    'Parábolas e Milagres de Jesus',
    '21 capítulos marcantes dos Evangelhos destacando os ensinos e sinais de Jesus.',
    'thematic',
    21,
    21
  )
ON CONFLICT (slug) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  total_days = EXCLUDED.total_days,
  total_chapters = EXCLUDED.total_chapters;

-- Dias do plano Parábolas e Milagres de Jesus (21 dias)
WITH p AS (
  SELECT id FROM public.reading_plan_templates WHERE slug = 'parabolas-milagres-21'
)
INSERT INTO public.reading_plan_days (plan_id, day_number, label, references_json)
SELECT p.id, v.day_number, v.label, v.refs::jsonb
FROM p
CROSS JOIN (
  VALUES
    (1, 'O Semeador e o Reino', '[{"book":40,"chapter":13}]'),
    (2, 'Bodas de Caná', '[{"book":43,"chapter":2}]'),
    (3, 'A Pesca Maravilhosa', '[{"book":42,"chapter":5}]'),
    (4, 'A Tempestade Acalmada', '[{"book":41,"chapter":4}]'),
    (5, 'A Filha de Jairo', '[{"book":41,"chapter":5}]'),
    (6, 'A Multiplicação dos Pães', '[{"book":43,"chapter":6}]'),
    (7, 'O Bom Samaritano', '[{"book":42,"chapter":10}]'),
    (8, 'A Ovelha, a Dracma e o Filho Pródigo', '[{"book":42,"chapter":15}]'),
    (9, 'O Rico e Lázaro', '[{"book":42,"chapter":16}]'),
    (10, 'Os Dez Leprosos', '[{"book":42,"chapter":17}]'),
    (11, 'A Viúva Persistente e o Fariseu', '[{"book":42,"chapter":18}]'),
    (12, 'Os Trabalhadores da Vinha', '[{"book":40,"chapter":20}]'),
    (13, 'A Cura do Cego de Nascença', '[{"book":43,"chapter":9}]'),
    (14, 'O Bom Pastor', '[{"book":43,"chapter":10}]'),
    (15, 'A Ressurreição de Lázaro', '[{"book":43,"chapter":11}]'),
    (16, 'As Dez Virgens e os Talentos', '[{"book":40,"chapter":25}]'),
    (17, 'A Videira Verdadeira', '[{"book":43,"chapter":15}]'),
    (18, 'A Cura no Tanque de Betesda', '[{"book":43,"chapter":5}]'),
    (19, 'O Centurião de Cafarnaum', '[{"book":40,"chapter":8}]'),
    (20, 'O Servo Impiedoso e o Perdão', '[{"book":40,"chapter":18}]'),
    (21, 'O Caminho de Emaús', '[{"book":42,"chapter":24}]')
) AS v(day_number, label, refs)
ON CONFLICT (plan_id, day_number) DO UPDATE SET
  label = EXCLUDED.label,
  references_json = EXCLUDED.references_json;
