# در فاز دوم ویوها فقط تمپلیت را نشان میدهند و منطق سرور نداریم
from django.urls import path
from django.views.generic import TemplateView, RedirectView

def page(name):
    return TemplateView.as_view(template_name=f"pages/{name}.html")

urlpatterns = [
    path("", RedirectView.as_view(pattern_name="login")),
    path("login/", page("login"), name="login"),
    path("register/", page("register"), name="register"),
    path("articles/", page("list"), name="list"),
    path("articles/form/", page("article_form"), name="article_form"),
    path("articles/detail/", page("detail"), name="detail"),
    path("articles/summary/", page("summary_form"), name="summary_form"),
    path("articles/share/", page("share"), name="share"),
    path("panel/users/", page("admin_users"), name="admin_users"),
    path("panel/categories/", page("admin_categories"), name="admin_categories"),
    path("panel/comments/", page("admin_comments"), name="admin_comments"),
    path("panel/reports/", page("admin_reports"), name="admin_reports"),
]
