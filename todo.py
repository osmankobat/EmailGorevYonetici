import streamlit as st
from models.database import DatabaseManager

# Veritabanı yöneticisi
db = DatabaseManager()

# Streamlit başlık
st.title("To-Do List")

# Görev ekleme formu
st.header("Yeni Görev Ekle")
with st.form("add_task_form"):
    title = st.text_input("Görev Başlığı", max_chars=100)
    description = st.text_area("Görev Açıklaması")
    priority = st.selectbox("Öncelik", ["low", "medium", "high"], index=1)
    submitted = st.form_submit_button("Görev Ekle")

    if submitted:
        if title.strip():
            db.add_manual_task(title=title, description=description, priority=priority)
            st.success("Görev başarıyla eklendi!")
        else:
            st.error("Görev başlığı boş olamaz.")

# Görevleri listeleme
st.header("Görevlerim")
manual_tasks = db.get_manual_tasks()

if manual_tasks:
    for task in manual_tasks:
        st.subheader(task.title)
        st.write(task.description or "Açıklama yok.")
        st.write(f"**Öncelik:** {task.priority.capitalize()}")
        st.write(f"**Oluşturulma Tarihi:** {task.created_at.strftime('%Y-%m-%d %H:%M:%S')}")
        st.markdown("---")
else:
    st.info("Henüz bir görev eklenmedi.")