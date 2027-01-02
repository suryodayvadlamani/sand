export const STUDY_TOPICS = [
  'transformers',
  'rag',
  'embeddings',
  'llm_evaluation',
  'agents',
  'llm_system_design',
  'ml_system_design',
  'ml_fundamentals',
  'ml_metrics',
  'mlops',
  'coding',
  'system_design',
  'product_sense',
  'product_metrics',
  'prioritisation',
  'product_strategy',
  'user_research',
  'stakeholder_management',
  'behavioural_stories',
  'communication',
  'mock_interview',
  'other',
] as const;
export type StudyTopic = (typeof STUDY_TOPICS)[number];

export type StudyResource = { title: string; by: string; url: string };

/**
 * One hand-picked source per topic. Links come only from this list, never from
 * the model, so a plan can't point at a page that doesn't exist. Topics without
 * a source we trust are absent.
 */
export const STUDY_RESOURCES: Partial<Record<StudyTopic, StudyResource>> = {
  transformers: {
    title: 'The Illustrated Transformer',
    by: 'Jay Alammar',
    url: 'https://jalammar.github.io/illustrated-transformer/',
  },
  rag: {
    title: 'Patterns for Building LLM-based Systems & Products',
    by: 'Eugene Yan',
    url: 'https://eugeneyan.com/writing/llm-patterns/',
  },
  embeddings: {
    title: 'Chunking Strategies for LLM Applications',
    by: 'Pinecone',
    url: 'https://www.pinecone.io/learn/chunking-strategies/',
  },
  llm_evaluation: {
    title: 'Your AI Product Needs Evals',
    by: 'Hamel Husain',
    url: 'https://hamel.dev/blog/posts/evals/',
  },
  agents: {
    title: 'Building effective agents',
    by: 'Anthropic',
    url: 'https://www.anthropic.com/research/building-effective-agents',
  },
  llm_system_design: {
    title: 'Building A Generative AI Platform',
    by: 'Chip Huyen',
    url: 'https://huyenchip.com/2024/07/25/genai-platform.html',
  },
  ml_system_design: {
    title: 'Rules of Machine Learning',
    by: 'Google',
    url: 'https://developers.google.com/machine-learning/guides/rules-of-ml',
  },
  ml_fundamentals: {
    title: 'Machine Learning Crash Course',
    by: 'Google',
    url: 'https://developers.google.com/machine-learning/crash-course',
  },
  ml_metrics: {
    title: 'Accuracy, precision and recall',
    by: 'Google',
    url: 'https://developers.google.com/machine-learning/crash-course/classification/accuracy-precision-recall',
  },
  mlops: {
    title: 'MLOps: continuous delivery and automation pipelines',
    by: 'Google Cloud',
    url: 'https://cloud.google.com/architecture/mlops-continuous-delivery-and-automation-pipelines-in-machine-learning',
  },
  coding: {
    title: 'Preparing for the Systems Design and Coding Interview',
    by: 'The Pragmatic Engineer',
    url: 'https://blog.pragmaticengineer.com/preparing-for-the-systems-design-and-coding-interviews/',
  },
  system_design: {
    title: 'The System Design Primer',
    by: 'Donne Martin',
    url: 'https://github.com/donnemartin/system-design-primer',
  },
  product_sense: {
    title: 'The definitive guide to mastering product sense interviews',
    by: 'Lenny’s Newsletter',
    url: 'https://www.lennysnewsletter.com/p/the-definitive-guide-to-mastering',
  },
  product_metrics: {
    title: 'Every product needs a North Star Metric',
    by: 'Amplitude',
    url: 'https://amplitude.com/blog/product-north-star-metric',
  },
  prioritisation: {
    title: 'Prioritization and trade-off interview questions',
    by: 'IGotAnOffer',
    url: 'https://igotanoffer.com/blogs/product-manager/prioritization-and-trade-off-interview-questions',
  },
  behavioural_stories: {
    title: 'The STAR method for behavioral interviews',
    by: 'MIT Career Advising',
    url: 'https://capd.mit.edu/resources/the-star-method-for-behavioral-interviews/',
  },
};
