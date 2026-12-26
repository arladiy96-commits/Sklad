package kz.sklad.picking;

import android.app.Activity;
import android.os.*;
import android.view.*;
import android.webkit.*;
import android.content.Intent;
import android.print.*;
import android.util.AtomicFile;
import android.widget.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private WebView web;
    private AtomicFile store;
    private String export;
    private static final int CSV=17;
    private static final String ORIGIN="https://sklad.invalid/";

    private String read(InputStream source) throws IOException {
        try(InputStream in=source; ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] b=new byte[8192];
            for(int n;(n=in.read(b))!=-1;)out.write(b,0,n);
            return out.toString("UTF-8");
        }
    }
    private void toast(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
    public final class Local {
        @JavascriptInterface public synchronized String load(){
            try {return read(store.openRead());}
            catch(FileNotFoundException e){return store.getBaseFile().exists()?"!":"";}
            catch(IOException e){return "!";}
        }
        @JavascriptInterface public synchronized boolean save(String value){
            FileOutputStream out=null;
            try {
                out=store.startWrite();
                out.write(value.getBytes(StandardCharsets.UTF_8));
                store.finishWrite(out);
                return true;
            }catch(IOException e){if(out!=null)store.failWrite(out);return false;}
        }
        @JavascriptInterface public void print(){
            runOnUiThread(()->{
                try{
                    String name="Лист сборки";
                    PrintManager pm=(PrintManager)getSystemService(PRINT_SERVICE);
                    pm.print(name,web.createPrintDocumentAdapter(name),new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                }catch(Exception e){toast("Печать недоступна на этом устройстве");}
            });
        }
        @JavascriptInterface public void csv(String data,String day){
            runOnUiThread(()->{
                export=data;
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("text/csv").putExtra(Intent.EXTRA_TITLE,"Склад-"+day+".csv");
                try{startActivityForResult(intent,CSV);}
                catch(Exception e){export=null;toast("Не удалось открыть выбор файла");}
            });
        }
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code!=CSV)return;
        String text=export;export=null;
        if(result!=RESULT_OK||data==null||data.getData()==null)return;
        if(text==null){toast("Повтори экспорт");return;}
        try(OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){
            out.write(text.getBytes(StandardCharsets.UTF_8));
        }catch(Exception e){toast("Не удалось сохранить CSV");return;}
        toast("Сводка сохранена");
    }
    private int bottomInset;
    private void applyBottomInset(){
        if(web==null)return;
        float dp=bottomInset/getResources().getDisplayMetrics().density;
        web.evaluateJavascript("document.documentElement.style.setProperty('--bottom-safe','"+dp+"px')",null);
    }
    private void immersiveNavigation(){
        Window window=getWindow();
        if(Build.VERSION.SDK_INT>=30){
            WindowInsetsController controller=window.getInsetsController();
            if(controller==null)return;
            controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            controller.setSystemBarsAppearance(WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            controller.hide(WindowInsets.Type.navigationBars());
        }else{
            window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                |View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        }
    }
    @Override public void onWindowFocusChanged(boolean focused){
        super.onWindowFocusChanged(focused);
        if(focused)immersiveNavigation();
    }
    @Override public void onCreate(Bundle bundle){
        super.onCreate(bundle);
        store=new AtomicFile(new File(getFilesDir(),"sklad.json"));
        getWindow().setStatusBarColor(0xff102c45);
        getWindow().setNavigationBarColor(android.graphics.Color.TRANSPARENT);
        if(Build.VERSION.SDK_INT>=29)getWindow().setNavigationBarContrastEnforced(false);
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(0xff102c45);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets p=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                // Keep the keyboard outside the WebView. Paint the app behind the gesture area.
                int keyboard=insets.getInsets(WindowInsets.Type.ime()).bottom;
                v.setPadding(p.left,p.top,p.right,keyboard);
                int safe=Math.max(0,p.bottom-keyboard);
                if(bottomInset!=safe){
                    bottomInset=safe;
                    v.post(this::applyBottomInset);
                }
                return WindowInsets.CONSUMED;
            });
        }
        web=new WebView(this);
        root.addView(web);setContentView(root);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        web.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView v,String url){
                applyBottomInset();
                immersiveNavigation();
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return true;}
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Local(),"Device");
        try{web.loadDataWithBaseURL(ORIGIN,read(getAssets().open("index.html")),"text/html","UTF-8",null);}
        catch(IOException e){toast("Не удалось загрузить Склад");finish();}
        if(Build.VERSION.SDK_INT>=33)getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0,this::back);
    }
    private void back(){web.evaluateJavascript("typeof goBack==='function' && goBack()",r->{if(!"true".equals(r))moveTaskToBack(true);});}
    @Override public void onBackPressed(){back();}
    @Override protected void onResume(){super.onResume();if(web!=null)web.evaluateJavascript("if(window.refreshDay)refreshDay()",null);}
    @Override protected void onDestroy(){if(web!=null){web.removeJavascriptInterface("Device");web.destroy();}super.onDestroy();}
}
