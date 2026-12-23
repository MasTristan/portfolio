// Compare un texte libre aux preuves du site. Volontairement simple et lisible :
// chaque règle renvoie à une preuve, et ce qui manque est dit.
import { fold } from './parse.js';

const EVIDENCE = [
  ['powerbi', /power ?bi/],
  ['dax', /\bdax\b|power ?query/],
  ['ssrs', /\bssrs\b|reporting services/],
  ['dashboards', /tableaux? de bord|dashboards?|\bkpis?\b|data ?viz|visuali[sz]ation/],
  ['sql', /\bsql\b|\brequetes?\b/],
  ['oracle', /\boracle\b|pl ?\/? ?sql/],
  ['sqlserver', /sql server|t-sql|\bmssql\b/],
  ['python', /\bpython\b|\bpandas\b/],
  ['etl', /\betl\b|\belt\b|pipelines?|automati[sz]|flux de donnees|alimentation/],
  ['ml', /machine learning|xgboost|scikit|apprentissage automatique|data scien|predicti/],
  ['forecast', /prevision|forecast|s&op|demand planning/],
  ['margin', /\bmarges?\b|\bmargins?\b|rentabilit|profitab|analyse des couts|cost analysis/],
  ['finance', /financ|controle de gestion|\bfp&a\b|comptab|accounting/],
  ['needs', /besoins?\b|specifications?|requirements?|cahier des charges|\bmoa\b|\bamoa\b|user stor/],
  ['workshops', /ateliers?|workshops?|parties prenantes|stakeholders?|comites?\b|steering|metiers\b/],
  ['agile', /\bagile\b|\bscrum\b|\bjira\b|backlog|kanban/],
  ['testing', /recettes?\b|\buat\b|acceptance test|tests? unitaires?|unit tests?|cas de tests?/],
  ['training', /formation des utilisateurs|former les|user training|train(ing)? (the )?users|conduite du changement|change management/],
  ['quality', /qualite des? donnees|data quality|fiabilis|data governance|gouvernance/],
  ['regulation', /\bbale\b|\bbasel\b|\bndod\b|\bcrr\b|\beba\b|reglementaire|regulatory|risque de credit|credit risk|\brwa\b|\bfrm\b/],
  ['explain', /explicab|explainab|interpretab|\bshap\b/],
  ['git', /\bgit\b|github|gitlab|ci\/cd|integration continue|continuous integration/],
  ['english', /\banglais\b|\benglish\b|bilingu/],
  ['degree', /ecole d.ingenieur|diplome d.ingenieur|\bbac ?\+ ?5\b|master.?s? degree|engineering degree|formation superieure/],
];

// Compétences listées au CV sans réalisation décrite sur le site.
const DECLARED = new Set(['dax', 'sqlserver']);

const GAPS = [
  ['Tableau', /\btableau (software|desktop|server|prep|cloud|public)\b|\btableau\b(?=\s*[,/)])/], ['Looker', /\blooker\b/], ['Qlik', /\bqlik/], ['BusinessObjects', /business ?objects|\bsap bo\b/],
  ['Microsoft Fabric', /microsoft fabric|\bms fabric\b/], ['Snowflake', /snowflake/], ['BigQuery', /big ?query/], ['Databricks', /databricks/], ['Spark', /\b(py)?spark\b/],
  ['dbt', /\bdbt\b/], ['Airflow', /airflow/], ['Azure', /\bazure\b/], ['AWS', /\baws\b|amazon web/], ['Google Cloud', /\bgcp\b|google cloud/],
  ['Talend', /talend/], ['Informatica', /informatica\b/], ['SSIS', /\bssis\b/], ['SSAS', /\bssas\b/], ['Kafka', /\bkafka\b/], ['Docker', /\bdocker\b/], ['Kubernetes', /kubernetes|\bk8s\b/],
  ['SAP', /\bsap\b/], ['Salesforce', /salesforce/], ['Dataiku', /dataiku/], ['Alteryx', /alteryx/], ['PostgreSQL', /postgres/], ['MySQL', /\bmysql\b/], ['MongoDB', /mongo/],
  ['Excel', /\bexcel\b/], ['VBA', /\bvba\b/], ['Scala', /\bscala\b/], ['Java', /\bjava\b/], ['JavaScript', /javascript|typescript/], ['Terraform', /terraform/],
  ['LLM', /\bllms?\b|ia generative|generative ai|\bgenai\b/], ['Deep learning', /deep learning|pytorch|tensorflow/], ['A/B testing', /a\/b test/],
];

export function matchBrief(text) {
  const t = fold(text);
  const gaps = GAPS.filter(([, re]) => re.test(t)).map(([name]) => name);
  // R et SAS ne se distinguent d'autres mots que par la casse et le contexte.
  if (/(^|[\s,/(])R(?=[\s,/).;]|$)(?!\s?&)/.test(text)) gaps.push('R');
  if (/\bSAS (Base|Guide|Viya|EG|Studio|Enterprise)\b|(logiciel|langage|Python,|R,|SQL,) SAS\b/.test(text)) gaps.push('SAS');
  const found = EVIDENCE.filter(([, re]) => re.test(t)).map(([id]) => id);
  return {
    covered: found.filter((id) => !DECLARED.has(id)),
    declared: found.filter((id) => DECLARED.has(id)),
    gaps,
    years: /\d+\s*(\+|a \d+|-\s*\d+|to \d+)?\s*(ans?|annees?|years?)\b[^.]{0,30}experience|experience[^.]{0,30}\d+\s*\+?\s*(ans?|annees?|years?)/.test(t),
  };
}
