"""
GitHub Copilot Entegrasyonu
Bu modül, GitHub Copilot API'yi kullanarak kod önerileri ve görev yönetimi sağlar.
"""

import os
import requests
from typing import List, Dict, Optional
from datetime import datetime
import json

class CopilotIntegration:
    def __init__(self, api_key=None):
        """
        GitHub Copilot entegrasyonu başlat
        
        Args:
            api_key: GitHub personal access token (Copilot API erişimi için)
        """
        self.api_key = api_key or os.getenv('GITHUB_TOKEN')
        self.api_base = "https://api.github.com"
        self.copilot_api_base = "https://copilot-proxy.githubusercontent.com"
        
        if not self.api_key:
            print("⚠️ GitHub token bulunamadı. GITHUB_TOKEN ortam değişkenini ayarlayın.")
    
    def is_available(self) -> bool:
        """Copilot entegrasyonunun kullanılabilir olup olmadığını kontrol et"""
        return self.api_key is not None
    
    def get_task_suggestions(self, task_description: str, context: Dict = None) -> List[Dict]:
        """
        Görev açıklamasına göre Copilot önerileri al
        
        Args:
            task_description: Görev açıklaması
            context: Ek bağlam bilgileri (email içeriği, proje bilgisi vb.)
        
        Returns:
            Liste: Önerilen görevler ve açıklamalar
        """
        if not self.is_available():
            return []
        
        try:
            # Copilot prompt oluştur
            prompt = self._create_copilot_prompt(task_description, context)
            
            # Copilot API çağrısı (bu örnek bir implementasyon)
            # Gerçek implementasyon GitHub Copilot API dokümantasyonuna göre güncellenmelidir
            suggestions = self._query_copilot(prompt)
            
            return suggestions
        
        except Exception as e:
            print(f"Copilot önerisi alınamadı: {str(e)}")
            return []
    
    def generate_code_snippet(self, task_title: str, requirements: str) -> Optional[str]:
        """
        Görev için kod snippet'i üret
        
        Args:
            task_title: Görev başlığı
            requirements: Gereksinimler
        
        Returns:
            str: Üretilen kod snippet'i veya None
        """
        if not self.is_available():
            return None
        
        try:
            prompt = f"""
Generate a Python code snippet for the following task:

Task: {task_title}
Requirements: {requirements}

Please provide clean, well-documented code.
"""
            
            response = self._query_copilot(prompt, mode='code')
            return response
        
        except Exception as e:
            print(f"Kod snippet'i üretilemedi: {str(e)}")
            return None
    
    def analyze_task_complexity(self, task_data: Dict) -> Dict:
        """
        Görevin karmaşıklığını analiz et
        
        Args:
            task_data: Görev verisi
        
        Returns:
            Dict: Karmaşıklık analizi (tahmin edilen süre, alt görevler, vb.)
        """
        if not self.is_available():
            return {
                'complexity': 'unknown',
                'estimated_hours': 0,
                'subtasks': []
            }
        
        try:
            prompt = f"""
Analyze the complexity of this task and provide:
1. Complexity level (low/medium/high)
2. Estimated hours to complete
3. Suggested subtasks

Task: {task_data.get('title', '')}
Description: {task_data.get('description', '')}

Return as JSON.
"""
            
            response = self._query_copilot(prompt, mode='analysis')
            return self._parse_complexity_response(response)
        
        except Exception as e:
            print(f"Karmaşıklık analizi yapılamadı: {str(e)}")
            return {
                'complexity': 'unknown',
                'estimated_hours': 0,
                'subtasks': []
            }
    
    def suggest_similar_tasks(self, task_data: Dict, existing_tasks: List[Dict]) -> List[Dict]:
        """
        Benzer görevleri öner
        
        Args:
            task_data: Mevcut görev
            existing_tasks: Var olan görevler listesi
        
        Returns:
            List: Benzer görevler
        """
        # Basit benzerlik kontrolü (iyileştirilebilir)
        similar_tasks = []
        
        task_keywords = set(task_data.get('title', '').lower().split())
        
        for existing_task in existing_tasks:
            existing_keywords = set(existing_task.get('title', '').lower().split())
            
            # Jaccard benzerliği
            intersection = task_keywords.intersection(existing_keywords)
            union = task_keywords.union(existing_keywords)
            
            if len(union) > 0:
                similarity = len(intersection) / len(union)
                
                if similarity > 0.3:  # %30'dan fazla benzerlik
                    similar_tasks.append({
                        'task': existing_task,
                        'similarity': similarity
                    })
        
        # Benzerliğe göre sırala
        similar_tasks.sort(key=lambda x: x['similarity'], reverse=True)
        
        return similar_tasks[:5]  # İlk 5 benzer görev
    
    def _create_copilot_prompt(self, description: str, context: Dict = None) -> str:
        """Copilot için prompt oluştur"""
        prompt = f"Task Description: {description}\n\n"
        
        if context:
            if context.get('email_subject'):
                prompt += f"Email Subject: {context['email_subject']}\n"
            if context.get('email_from'):
                prompt += f"From: {context['email_from']}\n"
            if context.get('category'):
                prompt += f"Category: {context['category']}\n"
        
        prompt += "\nSuggest actionable steps and best practices."
        
        return prompt
    
    def _query_copilot(self, prompt: str, mode: str = 'suggestion') -> any:
        """
        Copilot API'ye sorgu gönder
        
        Not: Bu gerçek bir GitHub Copilot API implementasyonu değildir.
        GitHub Copilot API dokümantasyonuna göre güncellenmeli.
        """
        if not self.is_available():
            return None
        
        headers = {
            'Authorization': f'token {self.api_key}',
            'Accept': 'application/vnd.github.v3+json',
            'Content-Type': 'application/json'
        }
        
        # Bu örnek bir implementasyondur
        # Gerçek Copilot API endpoint'i kullanılmalıdır
        
        # Şimdilik basit bir yanıt döndür
        if mode == 'code':
            return "# Generated code snippet\n# TODO: Implement functionality"
        elif mode == 'analysis':
            return {
                'complexity': 'medium',
                'estimated_hours': 4,
                'subtasks': []
            }
        else:
            return []
    
    def _parse_complexity_response(self, response: any) -> Dict:
        """Karmaşıklık analizi yanıtını parse et"""
        if isinstance(response, dict):
            return response
        
        try:
            if isinstance(response, str):
                return json.loads(response)
        except:
            pass
        
        return {
            'complexity': 'unknown',
            'estimated_hours': 0,
            'subtasks': []
        }
    
    def get_github_issues(self, repo_owner: str, repo_name: str) -> List[Dict]:
        """
        GitHub repository'sinden issue'ları çek
        
        Args:
            repo_owner: Repository sahibi
            repo_name: Repository adı
        
        Returns:
            List: GitHub issue'ları
        """
        if not self.is_available():
            return []
        
        try:
            url = f"{self.api_base}/repos/{repo_owner}/{repo_name}/issues"
            
            headers = {
                'Authorization': f'token {self.api_key}',
                'Accept': 'application/vnd.github.v3+json'
            }
            
            response = requests.get(url, headers=headers)
            response.raise_for_status()
            
            issues = response.json()
            
            # Issue'ları görev formatına çevir
            tasks = []
            for issue in issues:
                task = {
                    'title': f"GitHub Issue #{issue['number']}: {issue['title']}",
                    'description': issue.get('body', '')[:500],
                    'priority': self._determine_priority_from_labels(issue.get('labels', [])),
                    'status': 'pending' if issue['state'] == 'open' else 'completed',
                    'tags': [label['name'] for label in issue.get('labels', [])],
                    'url': issue['html_url'],
                    'github_issue_number': issue['number']
                }
                tasks.append(task)
            
            return tasks
        
        except Exception as e:
            print(f"GitHub issue'ları alınamadı: {str(e)}")
            return []
    
    def _determine_priority_from_labels(self, labels: List[Dict]) -> str:
        """GitHub label'larından öncelik belirle"""
        label_names = [label['name'].lower() for label in labels]
        
        if any(label in label_names for label in ['critical', 'urgent', 'high priority']):
            return 'high'
        elif any(label in label_names for label in ['low priority', 'enhancement']):
            return 'low'
        else:
            return 'medium'
    
    def create_github_issue(self, repo_owner: str, repo_name: str, task_data: Dict) -> Optional[str]:
        """
        Görevden GitHub issue oluştur
        
        Args:
            repo_owner: Repository sahibi
            repo_name: Repository adı
            task_data: Görev verisi
        
        Returns:
            str: Oluşturulan issue'nun URL'i veya None
        """
        if not self.is_available():
            return None
        
        try:
            url = f"{self.api_base}/repos/{repo_owner}/{repo_name}/issues"
            
            headers = {
                'Authorization': f'token {self.api_key}',
                'Accept': 'application/vnd.github.v3+json',
                'Content-Type': 'application/json'
            }
            
            # Issue verisi hazırla
            issue_data = {
                'title': task_data.get('title', 'Untitled Task'),
                'body': task_data.get('description', ''),
                'labels': task_data.get('tags', [])
            }
            
            response = requests.post(url, headers=headers, json=issue_data)
            response.raise_for_status()
            
            issue = response.json()
            return issue['html_url']
        
        except Exception as e:
            print(f"GitHub issue oluşturulamadı: {str(e)}")
            return None
